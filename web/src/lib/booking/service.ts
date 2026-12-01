/**
 * Booking service — the single place where booking state changes.
 * API routes, server actions, webhooks, admin and cron all call into here.
 *
 * Lifecycle:
 *   createBooking ─► pending_payment (slot held CHECKOUT_HOLD_MINUTES)
 *        │                 ├─ Stripe paid ─► fulfillBooking ─► confirmed ─► completed / no_show
 *        │                 └─ hold lapses ─► expired
 *        └─ total = $0 (gift card / 100% code) ─► confirmed immediately
 *   confirmed ─► cancelBooking (policy refund) ─► cancelled
 *   confirmed ─► rescheduleBooking ─► confirmed (new time)
 */
import "server-only";
import { and, eq, gt, gte, inArray, isNotNull, isNull, lt, ne, or, sql, type SQL } from "drizzle-orm";
import { getDb, type DB, type Tx } from "@/lib/db";
import {
  addons as addonsTable,
  bookingAddons,
  bookingEvents,
  bookings,
  customers,
  experiences,
  giftCards,
  giftCardTransactions,
  promoCodes,
  refunds,
  refundStripeIdConflict,
  waitlist,
  waivers,
  type Booking,
  type BookingSource,
  type Experience,
} from "@/lib/db/schema";
import { CHECKOUT_HOLD_MINUTES, integrations, siteUrl } from "@/lib/config";
import { newBookingCode, newToken, normalizeCode } from "@/lib/ids";
import { formatMoney } from "@/lib/money";
import { fmtDateShort, fmtDuration, fmtTimeRange, localDateKey, todayKey } from "@/lib/time";
import { computeQuote, isHigherPriceSlot, pickPriceRule, refundForCancellation, type Quote } from "./pricing";
import { getAvailability, isSlotFree, loadPriceRules } from "./availability";
import {
  CalcomError,
  calCancelBooking,
  calCreateBooking,
  calReleaseSlot,
  calRescheduleBooking,
  calReserveSlot,
} from "@/lib/integrations/calcom";
import { createCheckoutSession, expireCheckoutSession, refundPayment } from "@/lib/integrations/stripe";
import * as notify from "@/lib/email/notify";
import { getExperienceMeta } from "@/lib/experience-meta-db";
import { syncCalendarFeedsIfStale } from "@/lib/feeds";

/** Shown when someone tries to book an experience whose online booking is switched off (dates not set yet). */
export const INQUIRY_ONLY_MESSAGE = "Online booking isn't open for this experience yet. Send us a note and we'll find a date together.";

export class BookingError extends Error {
  constructor(
    message: string,
    public code:
      | "not_found"
      | "slot_unavailable"
      | "invalid"
      | "policy"
      | "payment"
      | "calendar"
      | "price_changed" = "invalid",
  ) {
    super(message);
  }
}

/* ------------------------------------------------------------------ */
/* Helpers                                                              */
/* ------------------------------------------------------------------ */

export async function logEvent(
  db: DB | Tx,
  bookingId: string,
  type: string,
  message: string,
  opts: { public?: boolean; actor?: "system" | "admin" | "customer"; data?: Record<string, unknown> } = {},
) {
  await db.insert(bookingEvents).values({
    bookingId,
    type,
    message,
    public: opts.public ?? false,
    actor: opts.actor ?? "system",
    data: opts.data ?? null,
  });
}

/** Serialise all writes for one resource group (prevents double-booking races). */
async function lockResource(tx: Tx, resourceGroup: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"rp:" + resourceGroup}))`);
}

async function upsertCustomer(
  tx: Tx,
  c: { email: string; name: string; phone?: string | null; language?: string },
  opts: { updateExisting?: boolean } = {},
): Promise<string> {
  const email = c.email.trim().toLowerCase();
  const [inserted] = await tx
    .insert(customers)
    .values({ email, name: c.name, phone: c.phone ?? null, language: c.language ?? "en" })
    .onConflictDoNothing({ target: customers.email })
    .returning({ id: customers.id });
  if (inserted) return inserted.id;
  const [existing] = await tx.select().from(customers).where(eq(customers.email, email)).limit(1);
  if (!existing) throw new Error("Failed to resolve customer");
  // Public checkouts are unverified: they never rewrite an existing profile (fulfillBooking does, once paid).
  if (opts.updateExisting === false) return existing.id;
  await tx
    .update(customers)
    .set({
      name: c.name || existing.name,
      phone: c.phone || existing.phone,
      language: c.language ?? existing.language,
      updatedAt: new Date(),
    })
    .where(eq(customers.id, existing.id));
  return existing.id;
}

export async function getBooking(idOrCode: string): Promise<Booking | undefined> {
  const db = await getDb();
  const [row] = await db
    .select()
    .from(bookings)
    .where(idOrCode.startsWith("RP-") ? eq(bookings.code, normalizeCode(idOrCode)) : eq(bookings.id, idOrCode))
    .limit(1);
  return row;
}

/** Look up a booking for the customer's manage page; constant-time-ish token check. */
export async function getBookingForCustomer(code: string, token: string): Promise<Booking | undefined> {
  const b = await getBooking(normalizeCode(code));
  if (!b || !token || b.manageToken.length !== token.length) return undefined;
  let diff = 0;
  for (let i = 0; i < token.length; i++) diff |= b.manageToken.charCodeAt(i) ^ token.charCodeAt(i);
  return diff === 0 ? b : undefined;
}

/* ------------------------------------------------------------------ */
/* Quote (shared by API + checkout)                                     */
/* ------------------------------------------------------------------ */

/** Unpaid checkouts whose hold hasn't lapsed, matching `where` (count + gift card cents they reserve). */
async function liveHolds(db: DB | Tx, where: SQL): Promise<{ n: number; cents: number }> {
  const [r] = await db
    .select({ n: sql<number>`count(*)::int`, cents: sql<number>`coalesce(sum(${bookings.giftCardCents}), 0)::int` })
    .from(bookings)
    .where(and(where, eq(bookings.status, "pending_payment"), gt(bookings.holdExpiresAt, new Date())));
  return { n: Number(r?.n ?? 0), cents: Number(r?.cents ?? 0) };
}

export type QuoteRequest = {
  experienceId: string;
  /** Slot start (ISO instant): smart pricing is decided here on the server, never taken from the client. */
  start: string;
  durationMinutes: number;
  guests: number;
  isPrivate?: boolean;
  addonIds?: string[];
  promoCode?: string | null;
  giftCardCode?: string | null;
};

export async function buildQuote(
  db: DB | Tx,
  req: QuoteRequest,
): Promise<{ experience: Experience; quote: Quote; promoId: string | null; giftCardId: string | null; giftCardError: string | null }> {
  const [experience] = await db.select().from(experiences).where(eq(experiences.id, req.experienceId)).limit(1);
  if (!experience || !experience.active) throw new BookingError("That experience isn't available.", "not_found");

  const addonRows =
    req.addonIds && req.addonIds.length
      ? (await db.select().from(addonsTable).where(and(inArray(addonsTable.id, req.addonIds), eq(addonsTable.active, true)))).filter(
          (a) => a.experienceId === null || a.experienceId === experience.id,
        )
      : [];

  let promo = null;
  if (req.promoCode?.trim()) {
    [promo] = await db.select().from(promoCodes).where(eq(promoCodes.code, normalizeCode(req.promoCode))).limit(1);
    // Unpaid checkouts still holding their slot count toward the usage limit, so one code can't ride N open checkouts.
    if (promo?.maxRedemptions != null) promo = { ...promo, redemptions: promo.redemptions + (await liveHolds(db, eq(bookings.promoCodeId, promo.id))).n };
  }

  let giftCard = null;
  let giftCardError: string | null = null;
  if (req.giftCardCode?.trim()) {
    [giftCard] = await db.select().from(giftCards).where(eq(giftCards.code, normalizeCode(req.giftCardCode))).limit(1);
    if (!giftCard || giftCard.status === "pending_payment") {
      giftCardError = "We couldn't find that gift card.";
      giftCard = null;
    } else {
      // Balance already promised to other open checkouts isn't available.
      const held = (await liveHolds(db, eq(bookings.giftCardId, giftCard.id))).cents;
      giftCard = { ...giftCard, balanceCents: Math.max(0, giftCard.balanceCents - held) };
      if (giftCard.status !== "active" || giftCard.balanceCents <= 0) {
        giftCardError = "That gift card has no balance left.";
        giftCard = null;
      }
    }
  }

  const meta = req.isPrivate ? await getExperienceMeta(experience.id, experience.slug) : null;
  const now = new Date();
  const quote = computeQuote({
    experience,
    durationMinutes: req.durationMinutes,
    guests: req.guests,
    isPrivate: Boolean(req.isPrivate),
    privateRateCents: meta?.privateRateCents ?? null,
    addons: addonRows.map((a) => ({ addon: a })),
    promo: promo ?? null,
    giftCardBalanceCents: giftCard?.balanceCents ?? 0,
    priceRule: pickPriceRule(await loadPriceRules(db), experience.id, new Date(req.start), now),
    now,
  });
  if (req.promoCode?.trim() && !promo) quote.promoError = "We don't recognise that code.";

  return {
    experience,
    quote,
    promoId: promo && !quote.promoError ? promo.id : null,
    giftCardId: giftCard?.id ?? null,
    giftCardError,
  };
}

/* ------------------------------------------------------------------ */
/* Create (public checkout + admin manual bookings)                     */
/* ------------------------------------------------------------------ */

export type CreateBookingInput = QuoteRequest & {
  start: string; // ISO instant
  contact: { name: string; email: string; phone?: string | null };
  language?: "en" | "es";
  notes?: string;
  occasion?: string | null;
  marketingOptIn?: boolean;
  gift?: { recipientName: string; recipientEmail?: string | null; message?: string | null } | null;
  /** The total the guest was shown. If the server's total differs, stop rather than charge a surprise. */
  expectedTotalCents?: number;
  /**
   * The participation release the guest ticked at checkout: the exact wording shown (never the client's copy)
   * plus where it came from. Stored as the booking's agreement record.
   */
  waiverAcceptance?: { version: string; text: string; ip?: string | null; userAgent?: string | null } | null;
};

export type CreateBookingResult = { booking: Booking; next: { type: "redirect"; url: string } };

export async function createBooking(input: CreateBookingInput): Promise<CreateBookingResult> {
  const db = await getDb();
  const start = new Date(input.start);
  if (Number.isNaN(start.getTime())) throw new BookingError("Pick a time.");
  if (input.promoCode && input.promoCode.length > 40) throw new BookingError("Invalid code.");

  const contactEmail = input.contact.email.trim().toLowerCase();
  // An address can't sit on more than a couple of unpaid checkouts (stops one person blocking the calendar).
  if ((await liveHolds(db, eq(bookings.contactEmail, contactEmail))).n >= 2)
    throw new BookingError("You already have checkouts in progress. Finish or cancel those first, or wait 30 minutes.", "policy");
  const { experience, quote, promoId, giftCardId, giftCardError } = await buildQuote(db, input);
  // Public checkout only: the host can still add these sessions by hand from the admin (createManualBooking).
  if ((await getExperienceMeta(experience.id, experience.slug)).inquiryOnly) throw new BookingError(INQUIRY_ONLY_MESSAGE, "policy");
  if (quote.promoError && input.promoCode) throw new BookingError(quote.promoError);
  if (giftCardError) throw new BookingError(giftCardError);
  if (input.expectedTotalCents != null && input.expectedTotalCents !== quote.totalCents)
    throw new BookingError(`The price for this time just changed to ${formatMoney(quote.totalCents)}. Please check it and confirm again.`, "price_changed");
  if (quote.totalCents > 0 && !integrations.stripe() && !integrations.testCheckout())
    throw new BookingError("Online payments aren't set up yet. Please contact us to book.", "payment");
  const end = new Date(start.getTime() + input.durationMinutes * 60_000);
  // Hold outlives Stripe Checkout's expires_at (CHECKOUT_HOLD_MINUTES + 1 min) so a valid payment can't land on an expired hold.
  const holdExpiresAt = new Date(Date.now() + (CHECKOUT_HOLD_MINUTES + 2) * 60_000);
  await syncCalendarFeedsIfStale();

  let joinsSession = false;
  const booking = await db.transaction(async (tx) => {
    await lockResource(tx, experience.resourceGroup);
    await lockResource(tx, `email:${contactEmail}`);
    if ((await liveHolds(tx, eq(bookings.contactEmail, contactEmail))).n >= 2) {
      throw new BookingError("You already have checkouts in progress. Finish or cancel those first, or wait 30 minutes.", "policy");
    }
    if (promoId) {
      await lockResource(tx, `promo:${promoId}`);
      const [promo] = await tx.select().from(promoCodes).where(eq(promoCodes.id, promoId)).limit(1);
      const now = new Date();
      const heldPromo = promo?.maxRedemptions != null ? (await liveHolds(tx, eq(bookings.promoCodeId, promoId))).n : 0;
      if (
        !promo ||
        !promo.active ||
        (promo.validFrom && promo.validFrom > now) ||
        (promo.validUntil && promo.validUntil < now) ||
        (promo.maxRedemptions != null && promo.redemptions + heldPromo >= promo.maxRedemptions)
      ) {
        throw new BookingError("That discount code is no longer available.", "invalid");
      }
    }
    if (giftCardId && quote.giftCardCents > 0) {
      await lockResource(tx, `gc:${giftCardId}`);
      const [gc] = await tx.select().from(giftCards).where(eq(giftCards.id, giftCardId)).limit(1);
      const heldGc = (await liveHolds(tx, eq(bookings.giftCardId, giftCardId))).cents;
      if (!gc || gc.status !== "active" || gc.balanceCents - heldGc < quote.giftCardCents) {
        throw new BookingError("That gift card no longer has enough balance for this booking.", "invalid");
      }
    }
    const isPrivate = Boolean(input.isPrivate);
    const free = await isSlotFree(tx, {
      experience,
      start,
      durationMinutes: input.durationMinutes,
      guests: input.guests,
      isPrivate,
    });
    if (!free.ok) throw new BookingError("Sorry, that time was just taken. Please pick another.", "slot_unavailable");
    joinsSession = free.shared;

    const customerId = await upsertCustomer(
      tx,
      { ...input.contact, language: input.language },
      { updateExisting: false },
    );
    const [b] = await tx
      .insert(bookings)
      .values({
        code: newBookingCode(),
        experienceId: experience.id,
        customerId,
        status: "pending_payment",
        paymentStatus: "unpaid",
        source: "direct",
        startAt: start,
        endAt: end,
        durationMinutes: input.durationMinutes,
        guests: input.guests,
        isPrivate,
        resourceGroup: experience.resourceGroup,
        contactName: input.contact.name.trim(),
        contactEmail,
        contactPhone: input.contact.phone?.trim() || null,
        language: input.language ?? "en",
        customerNotes: (input.notes ?? "").slice(0, 2000),
        occasion: input.occasion ?? null,
        subtotalCents: quote.subtotalCents,
        addonsCents: quote.addonsCents,
        priceAdjustCents: quote.priceAdjustCents,
        priceRuleName: quote.priceRuleName,
        discountCents: quote.discountCents,
        giftCardCents: quote.giftCardCents,
        totalCents: quote.totalCents,
        promoCodeId: promoId,
        giftCardId,
        isGift: Boolean(input.gift?.recipientName),
        giftRecipientName: input.gift?.recipientName ?? null,
        giftRecipientEmail: input.gift?.recipientEmail?.trim().toLowerCase() || null,
        giftMessage: input.gift?.message ?? null,
        holdExpiresAt,
        manageToken: newToken(),
      })
      .returning();
    if (quote.addonLines.length) {
      await tx.insert(bookingAddons).values(
        quote.addonLines.map((l) => ({
          bookingId: b.id,
          addonId: l.addonId,
          name: l.name,
          quantity: l.quantity,
          unitCents: l.unitCents,
          totalCents: l.totalCents,
        })),
      );
    }
    await logEvent(tx, b.id, "created", isPrivate ? "Private booking started — waiting for payment" : "Booking started — waiting for payment", {
      actor: "customer",
      public: false,
    });
    if (input.marketingOptIn) await logEvent(tx, b.id, "marketing_opt_in", "Guest ticked “send me news” at checkout", { actor: "customer" });
    if (input.waiverAcceptance) {
      await tx.insert(waivers).values({
        bookingId: b.id,
        signerName: input.contact.name.trim(),
        signerEmail: input.contact.email.trim().toLowerCase(),
        // The release tells guests sessions may be photographed or filmed and how to opt out; nobody opts out at checkout.
        recordingConsent: true,
        waiverVersion: input.waiverAcceptance.version,
        waiverText: input.waiverAcceptance.text,
        ip: input.waiverAcceptance.ip ?? null,
        userAgent: input.waiverAcceptance.userAgent?.slice(0, 500) ?? null,
      });
      await logEvent(tx, b.id, "waiver_agreed", `Guest agreed to the participation release at checkout (version ${input.waiverAcceptance.version})`, {
        actor: "customer",
        public: false,
      });
    }
    return b;
  });

  // Hold the slot in Cal.com too (it re-checks Google Calendar / Airbnb). A session already on the calendar is held.
  if (experience.calEventTypeId && !joinsSession) {
    try {
      const r = await calReserveSlot({
        eventTypeId: experience.calEventTypeId,
        start,
        durationMinutes: input.durationMinutes,
        holdMinutes: CHECKOUT_HOLD_MINUTES + 5,
      });
      if (r) await db.update(bookings).set({ calReservationUid: r.reservationUid }).where(eq(bookings.id, booking.id));
    } catch (err) {
      await db
        .update(bookings)
        .set({ status: "expired", holdExpiresAt: null, updatedAt: new Date() })
        .where(eq(bookings.id, booking.id));
      await logEvent(db, booking.id, "expired", "Calendar rejected the slot before payment", { data: { error: String(err) } });
      throw new BookingError("Sorry, that time is no longer available. Please pick another.", "slot_unavailable");
    }
  }

  // Nothing to charge → confirm now.
  if (quote.totalCents === 0) {
    const confirmed = await fulfillBooking(booking.id, { amountPaidCents: 0 });
    if (confirmed.status !== "confirmed") {
      const reason = confirmed.cancelReason ?? "Sorry, we couldn't confirm this booking. Please try again.";
      const isCodeOrCard = /discount code|gift card/i.test(reason);
      throw new BookingError(reason, isCodeOrCard ? "invalid" : "slot_unavailable");
    }
    return { booking: confirmed, next: { type: "redirect", url: siteUrl(`/booking/${booking.code}?t=${booking.manageToken}`) } };
  }

  if (!integrations.stripe()) {
    return {
      booking,
      next: { type: "redirect", url: siteUrl(`/checkout/test/booking/${booking.id}?t=${booking.manageToken}`) },
    };
  }

  const when = `${fmtDateShort(start)}, ${fmtTimeRange(start, end)} (New York time)`;
  const privateTag = booking.isPrivate ? " (Private)" : "";
  let session: { id: string; url: string };
  try {
    session = await createCheckoutSession({
      kind: "booking",
      refId: booking.id,
      email: booking.contactEmail,
      description: `${experience.name}${privateTag} · ${when} · ${booking.code}`,
      lines: [
        {
          name: `${experience.name}${privateTag} — ${fmtDuration(input.durationMinutes)}`,
          description: `${when} · ${input.guests} guest${input.guests > 1 ? "s" : ""}${booking.isPrivate ? " · Private session" : ""} · ${booking.code}`,
          // Charge the final amount as one line so discounts/gift cards reconcile exactly.
          amountCents: quote.totalCents,
        },
      ],
      successUrl: siteUrl(`/booking/${booking.code}?t=${booking.manageToken}&session_id={CHECKOUT_SESSION_ID}`),
      cancelUrl: siteUrl(`/book/${experience.slug}?cancelled=${booking.code}&t=${booking.manageToken}${booking.isPrivate ? "&private=1" : ""}`),
      expiresInMinutes: CHECKOUT_HOLD_MINUTES,
    });
  } catch (err) {
    await expireBooking(booking.id, "Checkout could not be started");
    throw err;
  }
  await db.update(bookings).set({ stripeCheckoutSessionId: session.id }).where(eq(bookings.id, booking.id));
  return { booking, next: { type: "redirect", url: session.url } };
}

/* ------------------------------------------------------------------ */
/* Payment received → confirm                                            */
/* ------------------------------------------------------------------ */

/**
 * Payment arrived for a booking that is no longer awaiting it (cancelled, no-show…).
 * Never re-confirm: record the payment once and refund it in full. Idempotent per
 * payment intent so a replayed webhook can't refund twice or double-count amountPaidCents.
 */
async function refundLatePayment(
  b: Booking,
  payment: { amountPaidCents: number; paymentIntentId?: string | null; checkoutSessionId?: string | null },
): Promise<Booking> {
  const db = await getDb();
  if (!payment.paymentIntentId || payment.amountPaidCents <= 0) return b;
  const [already] = await db
    .select({ id: refunds.id })
    .from(refunds)
    .innerJoin(bookings, eq(bookings.id, refunds.bookingId))
    .where(and(eq(refunds.bookingId, b.id), eq(bookings.stripePaymentIntentId, payment.paymentIntentId)))
    .limit(1);
  if (already) return b;

  const sameIntent = b.stripePaymentIntentId === payment.paymentIntentId;
  const idempotencyKey = sameIntent ? `rp-conflict-${b.id}` : `rp-late-${b.id}-${payment.paymentIntentId}`;
  const r = await refundPayment({
    paymentIntentId: payment.paymentIntentId,
    amountCents: payment.amountPaidCents,
    reason: "late payment",
    bookingId: b.id,
    idempotencyKey,
  });

  await db.transaction(async (tx) => {
    const [cur] = await tx.select().from(bookings).where(eq(bookings.id, b.id)).for("update").limit(1);
    if (!cur) return;
    if (r?.id) {
      const [ins] = await tx
        .insert(refunds)
        .values({ bookingId: b.id, amountCents: payment.amountPaidCents, reason: "Late payment on a cancelled booking", stripeRefundId: r.id })
        .onConflictDoNothing(refundStripeIdConflict)
        .returning({ id: refunds.id });
      if (!ins) return;
    } else {
      await tx.insert(refunds).values({ bookingId: b.id, amountCents: payment.amountPaidCents, reason: "Late payment on a cancelled booking", stripeRefundId: null });
    }
    const alreadyRecordedPayment = cur.stripePaymentIntentId === payment.paymentIntentId && cur.amountPaidCents >= payment.amountPaidCents;
    const nextPaid = alreadyRecordedPayment ? cur.amountPaidCents : cur.amountPaidCents + payment.amountPaidCents;
    const nextRefunded = Math.min(nextPaid, cur.amountRefundedCents + payment.amountPaidCents);
    await tx
      .update(bookings)
      .set({
        stripePaymentIntentId: payment.paymentIntentId,
        amountPaidCents: nextPaid,
        amountRefundedCents: nextRefunded,
        paymentStatus: "refunded",
        updatedAt: new Date(),
      })
      .where(eq(bookings.id, b.id));
    await logEvent(tx, b.id, "refunded", `Payment arrived after the booking was ${cur.status} — refunded ${(payment.amountPaidCents / 100).toFixed(2)} USD`, { public: true });
  });
  return (await getBooking(b.id))!;
}

export async function fulfillBooking(
  bookingId: string,
  payment: { amountPaidCents: number; paymentIntentId?: string | null; checkoutSessionId?: string | null },
): Promise<Booking> {
  const db = await getDb();
  const pre = await getBooking(bookingId);
  if (!pre) throw new BookingError("Booking not found", "not_found");
  if (pre.status === "confirmed" || pre.status === "completed") return pre; // idempotent
  // A late payment for a booking that was cancelled / no-show must never re-confirm it:
  // record the payment and refund it in full instead.
  if (pre.status !== "pending_payment" && pre.status !== "expired") {
    return refundLatePayment(pre, payment);
  }

  const [experience] = await db.select().from(experiences).where(eq(experiences.id, pre.experienceId)).limit(1);

  type FulfillTx =
    | { kind: "already"; booking: Booking }
    | { kind: "late"; booking: Booking }
    | { kind: "conflict"; booking: Booking; reason: string }
    | { kind: "confirmed"; booking: Booking };

  const result: FulfillTx = await db.transaction(async (tx) => {
    await lockResource(tx, pre.resourceGroup);
    const [b] = await tx.select().from(bookings).where(eq(bookings.id, bookingId)).for("update").limit(1);
    if (!b) throw new BookingError("Booking not found", "not_found");
    if (b.status === "confirmed" || b.status === "completed") return { kind: "already", booking: b };
    if (b.status !== "pending_payment" && b.status !== "expired") return { kind: "late", booking: b };

    const payableGuard = and(eq(bookings.id, b.id), inArray(bookings.status, ["pending_payment", "expired"]));

    // Paid after the hold lapsed (or the slot got taken): re-check.
    if (b.status !== "pending_payment" || (b.holdExpiresAt && b.holdExpiresAt < new Date())) {
      const free = await isSlotFree(tx, {
        experience,
        start: b.startAt,
        durationMinutes: b.durationMinutes,
        guests: b.guests,
        isPrivate: b.isPrivate,
        ignoreBookingId: b.id,
        skipNotice: true,
      });
      if (!free.ok) {
        const reason = "Slot was taken before payment completed";
        await tx
          .update(bookings)
          .set({
            status: "cancelled",
            paymentStatus: payment.amountPaidCents > 0 ? "paid" : "not_required",
            amountPaidCents: payment.amountPaidCents,
            stripePaymentIntentId: payment.paymentIntentId ?? b.stripePaymentIntentId,
            cancelledAt: new Date(),
            cancelledBy: "system",
            cancelReason: reason,
            updatedAt: new Date(),
          })
          .where(payableGuard);
        return { kind: "conflict", booking: b, reason };
      }
    }

    // Enforce promo redemption cap atomically before touching the gift card.
    if (b.promoCodeId) {
      const [promo] = await tx
        .update(promoCodes)
        .set({ redemptions: sql`${promoCodes.redemptions} + 1` })
        .where(and(eq(promoCodes.id, b.promoCodeId), or(isNull(promoCodes.maxRedemptions), lt(promoCodes.redemptions, promoCodes.maxRedemptions))))
        .returning({ id: promoCodes.id });
      if (!promo) {
        const reason = "Discount code reached its usage limit before payment completed";
        await tx
          .update(bookings)
          .set({
            status: "cancelled",
            paymentStatus: payment.amountPaidCents > 0 ? "paid" : "not_required",
            amountPaidCents: payment.amountPaidCents,
            stripePaymentIntentId: payment.paymentIntentId ?? b.stripePaymentIntentId,
            cancelledAt: new Date(),
            cancelledBy: "system",
            cancelReason: reason,
            updatedAt: new Date(),
          })
          .where(payableGuard);
        return { kind: "conflict", booking: b, reason };
      }
    }

    // Redeem the gift card atomically. If it no longer covers its share (spent elsewhere, voided),
    // don't confirm a booking that was only partly paid: cancel and refund like a slot conflict.
    const giftCardCents = b.giftCardCents;
    if (b.giftCardId && b.giftCardCents > 0) {
      const [gc] = await tx
        .update(giftCards)
        .set({
          balanceCents: sql`${giftCards.balanceCents} - ${b.giftCardCents}`,
          status: sql`case when ${giftCards.balanceCents} - ${b.giftCardCents} = 0 then 'depleted' else 'active' end`,
        })
        .where(and(eq(giftCards.id, b.giftCardId), eq(giftCards.status, "active"), gte(giftCards.balanceCents, b.giftCardCents)))
        .returning({ id: giftCards.id });
      if (!gc) {
        // Undo promo increment if we took one in this transaction.
        if (b.promoCodeId) {
          await tx.update(promoCodes).set({ redemptions: sql`greatest(0, ${promoCodes.redemptions} - 1)` }).where(eq(promoCodes.id, b.promoCodeId));
        }
        const reason = "Gift card balance no longer covered this booking";
        await tx
          .update(bookings)
          .set({
            status: "cancelled",
            paymentStatus: payment.amountPaidCents > 0 ? "paid" : "not_required",
            amountPaidCents: payment.amountPaidCents,
            stripePaymentIntentId: payment.paymentIntentId ?? b.stripePaymentIntentId,
            cancelledAt: new Date(),
            cancelledBy: "system",
            cancelReason: reason,
            updatedAt: new Date(),
          })
          .where(payableGuard);
        return { kind: "conflict", booking: b, reason };
      }
      await tx.insert(giftCardTransactions).values({ giftCardId: gc.id, bookingId: b.id, amountCents: -b.giftCardCents, note: `Booking ${b.code}` });
    }

    const [updated] = await tx
      .update(bookings)
      .set({
        status: "confirmed",
        paymentStatus: payment.amountPaidCents > 0 ? "paid" : "not_required",
        amountPaidCents: payment.amountPaidCents,
        giftCardCents,
        stripePaymentIntentId: payment.paymentIntentId ?? b.stripePaymentIntentId,
        stripeCheckoutSessionId: payment.checkoutSessionId ?? b.stripeCheckoutSessionId,
        holdExpiresAt: null,
        confirmedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(payableGuard)
      .returning();
    if (!updated) return { kind: "already", booking: b };

    await logEvent(
      tx,
      b.id,
      "confirmed",
      payment.amountPaidCents > 0 ? `Payment received (${(payment.amountPaidCents / 100).toFixed(2)} USD) — booking confirmed` : "Booking confirmed",
      { public: true },
    );
    // Paid: now the contact details are worth keeping on the customer profile.
    if (updated.customerId) {
      await tx
        .update(customers)
        .set({ name: updated.contactName, phone: updated.contactPhone ?? sql`${customers.phone}`, language: updated.language, updatedAt: new Date() })
        .where(eq(customers.id, updated.customerId));
      // The checkout tick counts once the booking is real (an unpaid form proves nothing), and never undoes an unsubscribe.
      const [tick] = await tx.select({ id: bookingEvents.id }).from(bookingEvents).where(and(eq(bookingEvents.bookingId, b.id), eq(bookingEvents.type, "marketing_opt_in"))).limit(1);
      if (tick) await tx.update(customers).set({ marketingOptIn: true }).where(and(eq(customers.id, updated.customerId), isNull(customers.unsubscribedAt)));
    }
    return { kind: "confirmed", booking: updated };
  });

  if (result.kind === "already") return result.booking;
  if (result.kind === "late") return refundLatePayment(result.booking, payment);

  if (result.kind === "conflict") {
    const why = result.reason;
    await calReleaseSlot(result.booking.calReservationUid);
    if (payment.paymentIntentId && payment.amountPaidCents > 0) {
      const r = await refundPayment({
        paymentIntentId: payment.paymentIntentId,
        amountCents: payment.amountPaidCents,
        reason: why,
        bookingId,
        idempotencyKey: `rp-conflict-${bookingId}`,
      });
      await db
        .insert(refunds)
        .values({ bookingId, amountCents: payment.amountPaidCents, reason: why, stripeRefundId: r?.id ?? null })
        .onConflictDoNothing(refundStripeIdConflict);
      await db.update(bookings).set({ paymentStatus: "refunded", amountRefundedCents: payment.amountPaidCents }).where(eq(bookings.id, bookingId));
    }
    await logEvent(db, bookingId, "cancelled", payment.amountPaidCents > 0 ? `${why} — refunded in full` : why, { public: true });
    if (payment.amountPaidCents > 0) {
      await notify.sendSlotConflictRefund(bookingId);
      await notify.sendHostBookingAlert(bookingId, "cancelled");
    }
    return (await getBooking(bookingId))!;
  }

  let booking = result.booking;

  // Put it on the shared calendar (Cal.com → Google → Airbnb), unless a sibling booking in the same shared session is already on Cal.com.
  if (experience.calEventTypeId && !booking.calBookingUid) {
    await calReleaseSlot(booking.calReservationUid);
    const [sibling] = await db
      .select({ id: bookings.id })
      .from(bookings)
      .where(
        and(
          ne(bookings.id, booking.id),
          eq(bookings.experienceId, booking.experienceId),
          eq(bookings.startAt, booking.startAt),
          eq(bookings.endAt, booking.endAt),
          eq(bookings.status, "confirmed"),
          isNotNull(bookings.calBookingUid),
        ),
      )
      .limit(1);
    if (!sibling) {
      try {
        const cal = await calCreateBooking({
          eventTypeId: experience.calEventTypeId,
          start: booking.startAt,
          durationMinutes: booking.durationMinutes,
          attendee: { name: booking.contactName, email: booking.contactEmail, phone: booking.contactPhone, language: booking.language },
          metadata: { rpBookingId: booking.id, rpCode: booking.code, guests: String(booking.guests), source: "website" },
          notes: booking.customerNotes,
        });
        if (cal) {
          [booking] = await db.update(bookings).set({ calBookingUid: cal.uid, calReservationUid: null }).where(eq(bookings.id, booking.id)).returning();
          await logEvent(db, booking.id, "calendar", "Added to calendar (Cal.com / Google)");
        }
      } catch (err) {
        // Payment is captured and our DB already holds the slot; flag for the host
        // rather than refunding automatically (Cal.com may just be down).
        const msg = err instanceof CalcomError ? err.message : String(err);
        await logEvent(db, booking.id, "calendar_error", `Couldn't add to Cal.com — please check the calendar: ${msg}`, {});
      }
    }
  }

  const confStatus = await notify.tryBookingConfirmation(booking.id);
  await notify.sendHostBookingAlert(booking.id, "new");
  if (confStatus === "sent") {
    await db.update(bookings).set({ confirmationSentAt: new Date() }).where(eq(bookings.id, booking.id));
  }
  return booking;
}

/* ------------------------------------------------------------------ */
/* Expire abandoned holds                                                */
/* ------------------------------------------------------------------ */

export async function expireBooking(bookingId: string, reason = "Checkout not completed"): Promise<void> {
  const db = await getDb();
  const pre = await getBooking(bookingId);
  if (!pre || pre.status !== "pending_payment") return;
  const expired = await db.transaction(async (tx) => {
    await lockResource(tx, pre.resourceGroup);
    const [b] = await tx
      .update(bookings)
      .set({ status: "expired", holdExpiresAt: null, updatedAt: new Date() })
      .where(and(eq(bookings.id, bookingId), eq(bookings.status, "pending_payment")))
      .returning();
    if (!b) return null;
    await logEvent(tx, b.id, "expired", reason);
    return b;
  });
  if (!expired) return;
  await calReleaseSlot(expired.calReservationUid);
  await expireCheckoutSession(expired.stripeCheckoutSessionId);
  await notifyWaitlistForDate(expired.experienceId, localDateKey(expired.startAt));
}

/** Expire holds that lapsed > 5 min ago (grace lets in-flight Stripe webhooks land first). */
export async function expireStaleHolds(now = new Date()): Promise<number> {
  const db = await getDb();
  const stale = await db
    .select({ id: bookings.id })
    .from(bookings)
    .where(and(eq(bookings.status, "pending_payment"), lt(bookings.holdExpiresAt, new Date(now.getTime() - 5 * 60_000))));
  for (const s of stale) await expireBooking(s.id, "Hold lapsed — checkout not completed");
  return stale.length;
}

/* ------------------------------------------------------------------ */
/* Cancel                                                                */
/* ------------------------------------------------------------------ */

export type RefundMode = "policy" | "full" | "none" | { cardCents: number };

export async function cancelBooking(
  bookingId: string,
  opts: { by: "customer" | "admin" | "system"; reason?: string; refund?: RefundMode; notifyCustomer?: boolean },
): Promise<{ booking: Booking; refundedCardCents: number; refundedGiftCardCents: number }> {
  const db = await getDb();
  const b = await getBooking(bookingId);
  if (!b) throw new BookingError("Booking not found", "not_found");
  if (b.status === "pending_payment") {
    await expireBooking(b.id, "Cancelled before payment");
    return { booking: (await getBooking(b.id))!, refundedCardCents: 0, refundedGiftCardCents: 0 };
  }
  if (b.status !== "confirmed") throw new BookingError("This booking can't be cancelled.", "policy");
  const [experience] = await db.select().from(experiences).where(eq(experiences.id, b.experienceId)).limit(1);

  const policy = refundForCancellation({
    startAt: b.startAt,
    cancellationHours: experience.cancellationHours,
    amountPaidCents: b.amountPaidCents,
    amountRefundedCents: b.amountRefundedCents,
    giftCardCents: b.giftCardCents,
  });
  const mode = opts.refund ?? "policy";
  if (opts.by === "customer" && !policy.eligible) {
    throw new BookingError(
      `Free cancellation ended ${experience.cancellationHours} hours before your session. Reply to your confirmation email and we'll see what we can do.`,
      "policy",
    );
  }
  const remainingCard = Math.max(0, b.amountPaidCents - b.amountRefundedCents);
  let cardCents = 0;
  let giftCents = 0;
  if (mode === "policy") {
    cardCents = policy.cardCents;
    giftCents = policy.giftCardCents;
  } else if (mode === "full") {
    cardCents = remainingCard;
    giftCents = b.giftCardCents;
  } else if (typeof mode === "object") {
    cardCents = Math.min(remainingCard, Math.max(0, Math.round(mode.cardCents)));
  }

  let offlineRefundDueCents = 0;
  if (cardCents > 0 && !b.stripePaymentIntentId && integrations.stripe()) {
    if (b.source === "direct") {
      throw new BookingError("No Stripe payment is linked to this booking — refund it in the Stripe dashboard.", "payment");
    }
    if (opts.by === "customer") {
      offlineRefundDueCents = cardCents;
      cardCents = 0;
    }
  }

  // Claim the cancellation first: only one concurrent request gets the row, so refunds can't run twice.
  const [claimed] = await db
    .update(bookings)
    .set({ status: "cancelled", cancelledAt: new Date(), cancelledBy: opts.by, cancelReason: opts.reason ?? null, updatedAt: new Date() })
    .where(and(eq(bookings.id, b.id), eq(bookings.status, "confirmed")))
    .returning({ id: bookings.id });
  if (!claimed) throw new BookingError("This booking was already cancelled.", "policy");

  let stripeRefundId: string | null = null;
  if (cardCents > 0 && b.stripePaymentIntentId) {
    try {
      const r = await refundPayment({
        paymentIntentId: b.stripePaymentIntentId,
        amountCents: cardCents,
        reason: opts.reason,
        bookingId: b.id,
        idempotencyKey: `rp-cancel-${b.id}-${cardCents}`,
      });
      stripeRefundId = r?.id ?? null;
    } catch (err) {
      // Refund failed: put the booking back ONLY if the slot is still free (never double-book).
      await db.transaction(async (tx) => {
        await lockResource(tx, b.resourceGroup);
        const free = await isSlotFree(tx, {
          experience,
          start: b.startAt,
          durationMinutes: b.durationMinutes,
          guests: b.guests,
          isPrivate: b.isPrivate,
          ignoreBookingId: b.id,
          skipNotice: true,
        });
        if (free.ok) {
          await tx
            .update(bookings)
            .set({ status: "confirmed", cancelledAt: null, cancelledBy: null, cancelReason: null, updatedAt: new Date() })
            .where(eq(bookings.id, b.id));
        } else {
          await logEvent(tx, b.id, "note", "Stripe refund failed during cancellation and the slot was already taken — process refund manually in Stripe.", {
            actor: "system",
          });
        }
      });
      throw err;
    }
  }
  if (offlineRefundDueCents > 0) {
    await logEvent(db, b.id, "note", `Guest cancelled an offline-paid booking (${b.source}) — refund ${formatMoney(offlineRefundDueCents, { showCents: true })} manually if needed.`, {
      actor: "system",
    });
  }

  const booking = await db.transaction(async (tx) => {
    const [fresh] = await tx.select().from(bookings).where(eq(bookings.id, b.id)).for("update").limit(1);
    if (giftCents > 0 && b.giftCardId) {
      // Atomic credit; a voided card is never revived — the host decides what to do instead.
      const [gc] = await tx
        .update(giftCards)
        .set({ balanceCents: sql`${giftCards.balanceCents} + ${giftCents}`, status: "active" })
        .where(and(eq(giftCards.id, b.giftCardId), sql`${giftCards.status} <> 'void'`))
        .returning({ id: giftCards.id });
      if (gc) await tx.insert(giftCardTransactions).values({ giftCardId: gc.id, bookingId: b.id, amountCents: giftCents, note: `Refund for ${b.code}` });
      else {
        await logEvent(tx, b.id, "note", `Gift card is void — ${(giftCents / 100).toFixed(2)} USD was NOT returned to it. Decide whether to refund another way.`, { actor: "system" });
        giftCents = 0;
      }
    }
    if (cardCents > 0 || giftCents > 0) {
      await tx
        .insert(refunds)
        .values({
          bookingId: b.id,
          amountCents: cardCents,
          giftCardCents: giftCents,
          reason: opts.reason ?? "Cancellation",
          stripeRefundId,
          createdBy: opts.by,
        })
        .onConflictDoNothing(refundStripeIdConflict);
    }
    const baseRefunded = fresh?.amountRefundedCents ?? b.amountRefundedCents;
    const refunded = Math.min(b.amountPaidCents, baseRefunded + cardCents);
    const [u] = await tx
      .update(bookings)
      .set({
        status: "cancelled",
        cancelledAt: new Date(),
        cancelledBy: opts.by,
        cancelReason: opts.reason ?? null,
        amountRefundedCents: refunded,
        paymentStatus:
          b.amountPaidCents === 0 ? b.paymentStatus : refunded >= b.amountPaidCents ? "refunded" : refunded > 0 ? "partially_refunded" : b.paymentStatus,
        updatedAt: new Date(),
      })
      .where(eq(bookings.id, b.id))
      .returning();
    if (b.promoCodeId && b.status === "confirmed" && new Date() < b.startAt) {
      await tx
        .update(promoCodes)
        .set({ redemptions: sql`greatest(${promoCodes.redemptions} - 1, 0)` })
        .where(eq(promoCodes.id, b.promoCodeId));
    }
    const money = cardCents > 0 ? ` — ${(cardCents / 100).toFixed(2)} USD refunded to card` : "";
    const gift = giftCents > 0 ? ` — ${(giftCents / 100).toFixed(2)} USD returned to gift card` : "";
    await logEvent(tx, b.id, "cancelled", `Booking cancelled by ${opts.by}${money}${gift}`, {
      public: true,
      actor: opts.by,
      data: { reason: opts.reason },
    });
    return u;
  });

  // Preserve Cal.com slot protection if another confirmed guest remains in this shared session.
  if (b.calBookingUid) {
    const [sibling] = await db
      .select({ id: bookings.id })
      .from(bookings)
      .where(
        and(
          ne(bookings.id, b.id),
          eq(bookings.experienceId, b.experienceId),
          eq(bookings.startAt, b.startAt),
          eq(bookings.endAt, b.endAt),
          eq(bookings.status, "confirmed"),
          isNull(bookings.calBookingUid),
        ),
      )
      .limit(1);
    if (sibling) {
      await db.update(bookings).set({ calBookingUid: b.calBookingUid }).where(eq(bookings.id, sibling.id));
      await db.update(bookings).set({ calBookingUid: null }).where(eq(bookings.id, b.id));
    } else {
      try {
        await calCancelBooking(b.calBookingUid, opts.reason ?? `Cancelled by ${opts.by}`);
      } catch (err) {
        await logEvent(db, b.id, "calendar_error", `Couldn't remove from Cal.com — delete it manually: ${String(err)}`);
      }
    }
  }

  if (opts.notifyCustomer !== false) await notify.sendBookingCancelled(b.id, { cardCents, giftCardCents: giftCents, offlineRefundDueCents });
  if (opts.by !== "admin") await notify.sendHostBookingAlert(b.id, "cancelled");
  await notifyWaitlistForDate(b.experienceId, localDateKey(b.startAt));
  return { booking, refundedCardCents: cardCents, refundedGiftCardCents: giftCents };
}

/* ------------------------------------------------------------------ */
/* Reschedule                                                            */
/* ------------------------------------------------------------------ */

export const MAX_CUSTOMER_RESCHEDULES = 1;
/** "once" / "twice" / "3 times", for guest-facing copy. */
export const rescheduleLimitWords = (n: number = MAX_CUSTOMER_RESCHEDULES) => (n === 1 ? "once" : n === 2 ? "twice" : `${n} times`);

export async function rescheduleBooking(
  bookingId: string,
  newStartIso: string,
  opts: { by: "customer" | "admin"; durationMinutes?: number; reason?: string; force?: boolean; notifyCustomer?: boolean },
): Promise<Booking> {
  const db = await getDb();
  const b = await getBooking(bookingId);
  if (!b) throw new BookingError("Booking not found", "not_found");
  if (b.status !== "confirmed") throw new BookingError("Only confirmed bookings can be moved.", "policy");
  const [experience] = await db.select().from(experiences).where(eq(experiences.id, b.experienceId)).limit(1);
  const newStart = new Date(newStartIso);
  if (Number.isNaN(newStart.getTime())) throw new BookingError("Pick a valid time.", "invalid");
  const duration = opts.durationMinutes ?? b.durationMinutes;
  if (opts.by === "customer") {
    if (duration !== b.durationMinutes) throw new BookingError("To change the length of your session, contact us.", "policy");
    const deadline = new Date(b.startAt.getTime() - experience.cancellationHours * 3600_000);
    if (new Date() > deadline)
      throw new BookingError(`Changes are possible up to ${experience.cancellationHours} hours before your session.`, "policy");
    if (b.rescheduleCount >= MAX_CUSTOMER_RESCHEDULES)
      throw new BookingError(`This booking has already been moved ${rescheduleLimitWords()} — reply to your confirmation email and we'll help.`, "policy");
    if (newStart.getTime() !== b.startAt.getTime()) {
      const rules = await loadPriceRules(db);
      const targetRule = pickPriceRule(rules, experience.id, newStart, new Date());
      if (isHigherPriceSlot(b, targetRule?.adjustPercent ?? 0)) {
        throw new BookingError(
          "That time is priced higher than your current booking. Pick another time at the same rate, or reply to your confirmation email and we'll help you upgrade.",
          "policy",
        );
      }
    }
  }
  if (!opts.force) await syncCalendarFeedsIfStale();

  const { updated, previousStart, previousEnd, hadCalUid } = await db.transaction(async (tx) => {
    await lockResource(tx, b.resourceGroup);
    const [fresh] = await tx.select().from(bookings).where(eq(bookings.id, b.id)).for("update").limit(1);
    if (!fresh || fresh.status !== "confirmed") throw new BookingError("Only confirmed bookings can be moved.", "policy");
    if (opts.by === "customer") {
      const deadline = new Date(fresh.startAt.getTime() - experience.cancellationHours * 3600_000);
      if (new Date() > deadline)
        throw new BookingError(`Changes are possible up to ${experience.cancellationHours} hours before your session.`, "policy");
      if (fresh.rescheduleCount >= MAX_CUSTOMER_RESCHEDULES)
        throw new BookingError(`This booking has already been moved ${rescheduleLimitWords()} — reply to your confirmation email and we'll help.`, "policy");
    }
    if (!opts.force) {
      const free = await isSlotFree(tx, {
        experience,
        start: newStart,
        durationMinutes: duration,
        guests: fresh.guests,
        isPrivate: fresh.isPrivate,
        ignoreBookingId: fresh.id,
        skipNotice: opts.by === "admin",
      });
      if (!free.ok) throw new BookingError("That time isn't available.", "slot_unavailable");
    }
    const [u] = await tx
      .update(bookings)
      .set({
        startAt: newStart,
        endAt: new Date(newStart.getTime() + duration * 60_000),
        durationMinutes: duration,
        rescheduleCount: opts.by === "customer" ? sql`${bookings.rescheduleCount} + 1` : fresh.rescheduleCount,
        reminderSentAt: null,
        checkedInAt: null,
        updatedAt: new Date(),
      })
      .where(and(eq(bookings.id, fresh.id), eq(bookings.status, "confirmed")))
      .returning();
    if (!u) throw new BookingError("Only confirmed bookings can be moved.", "policy");
    await logEvent(tx, fresh.id, "rescheduled", `Moved from ${fmtDateShort(fresh.startAt)} ${fmtTimeRange(fresh.startAt, fresh.endAt)} to ${fmtDateShort(newStart)} ${fmtTimeRange(newStart, u.endAt)}`, {
      public: true,
      actor: opts.by,
      data: { from: fresh.startAt.toISOString(), to: newStart.toISOString(), reason: opts.reason },
    });
    return { updated: u, previousStart: fresh.startAt, previousEnd: fresh.endAt, hadCalUid: fresh.calBookingUid };
  });

  let final = updated;
  if (experience.calEventTypeId) {
    const [oldSibling] = hadCalUid
      ? await db
          .select({ id: bookings.id })
          .from(bookings)
          .where(
            and(
              ne(bookings.id, final.id),
              eq(bookings.experienceId, final.experienceId),
              eq(bookings.startAt, previousStart),
              eq(bookings.endAt, previousEnd),
              eq(bookings.status, "confirmed"),
              isNull(bookings.calBookingUid),
            ),
          )
          .limit(1)
      : [];
    const [newSibling] = await db
      .select({ id: bookings.id })
      .from(bookings)
      .where(
        and(
          ne(bookings.id, final.id),
          eq(bookings.experienceId, final.experienceId),
          eq(bookings.startAt, final.startAt),
          eq(bookings.endAt, final.endAt),
          eq(bookings.status, "confirmed"),
          isNotNull(bookings.calBookingUid),
        ),
      )
      .limit(1);

    try {
      if (hadCalUid && oldSibling) {
        // Leave the old Cal.com event protecting the remaining sibling; transfer ownership.
        await db.update(bookings).set({ calBookingUid: hadCalUid }).where(eq(bookings.id, oldSibling.id));
        [final] = await db.update(bookings).set({ calBookingUid: null }).where(eq(bookings.id, final.id)).returning();
        if (!newSibling) {
          const cal = await calCreateBooking({
            eventTypeId: experience.calEventTypeId,
            start: newStart,
            durationMinutes: duration,
            attendee: { name: final.contactName, email: final.contactEmail, phone: final.contactPhone, language: final.language },
            metadata: { rpBookingId: final.id, rpCode: final.code, guests: String(final.guests), source: "website" },
            notes: final.customerNotes,
          });
          if (cal?.uid) [final] = await db.update(bookings).set({ calBookingUid: cal.uid }).where(eq(bookings.id, final.id)).returning();
        }
      } else if (hadCalUid && newSibling) {
        // Target slot already protected by a sibling; cancel our old Cal.com event.
        await calCancelBooking(hadCalUid, opts.reason ?? `Rescheduled by ${opts.by}`);
        [final] = await db.update(bookings).set({ calBookingUid: null }).where(eq(bookings.id, final.id)).returning();
      } else if (hadCalUid) {
        const cal = await calRescheduleBooking(hadCalUid, newStart, duration, opts.reason ?? `Rescheduled by ${opts.by}`);
        if (cal?.uid && cal.uid !== hadCalUid) {
          [final] = await db.update(bookings).set({ calBookingUid: cal.uid }).where(eq(bookings.id, final.id)).returning();
        }
      } else if (!newSibling) {
        // Moving a shared-session guest (who had no Cal.com event) onto a fresh slot: create one.
        const cal = await calCreateBooking({
          eventTypeId: experience.calEventTypeId,
          start: newStart,
          durationMinutes: duration,
          attendee: { name: final.contactName, email: final.contactEmail, phone: final.contactPhone, language: final.language },
          metadata: { rpBookingId: final.id, rpCode: final.code, guests: String(final.guests), source: "website" },
          notes: final.customerNotes,
        });
        if (cal?.uid) [final] = await db.update(bookings).set({ calBookingUid: cal.uid }).where(eq(bookings.id, final.id)).returning();
      }
    } catch (err) {
      await logEvent(db, final.id, "calendar_error", `Couldn't update the Cal.com event — check the calendar: ${String(err)}`);
    }
  }

  if (opts.notifyCustomer !== false) await notify.sendBookingRescheduled(final.id, previousStart);
  if (opts.by === "customer") await notify.sendHostBookingAlert(final.id, "rescheduled");
  await notifyWaitlistForDate(final.experienceId, localDateKey(previousStart));
  return final;
}

/* ------------------------------------------------------------------ */
/* Admin operations                                                      */
/* ------------------------------------------------------------------ */

export async function refundBooking(bookingId: string, amountCents: number, reason: string): Promise<Booking> {
  const db = await getDb();
  const b = await getBooking(bookingId);
  if (!b) throw new BookingError("Booking not found", "not_found");
  const remaining = b.amountPaidCents - b.amountRefundedCents;
  const amount = Math.min(remaining, Math.round(amountCents));
  if (amount <= 0) throw new BookingError("Nothing left to refund.", "payment");
  let stripeRefundId: string | null = null;
  if (b.stripePaymentIntentId) {
    const r = await refundPayment({
      paymentIntentId: b.stripePaymentIntentId,
      amountCents: amount,
      reason,
      bookingId,
      idempotencyKey: `rp-refund-${bookingId}-${b.amountRefundedCents}-${amount}`,
    });
    stripeRefundId = r?.id ?? null;
  } else if (integrations.stripe() && b.source === "direct") {
    throw new BookingError("No Stripe payment is linked to this booking.", "payment");
  }
  return db.transaction(async (tx) => {
    const [fresh] = await tx.select().from(bookings).where(eq(bookings.id, b.id)).for("update").limit(1);
    if (!fresh) throw new BookingError("Booking not found", "not_found");
    await tx
      .insert(refunds)
      .values({ bookingId: b.id, amountCents: amount, reason, stripeRefundId, createdBy: "admin" })
      .onConflictDoNothing(refundStripeIdConflict);
    const [sumRow] = await tx
      .select({ total: sql<number>`coalesce(sum(${refunds.amountCents} - ${refunds.giftCardCents}), 0)::int` })
      .from(refunds)
      .where(eq(refunds.bookingId, b.id));
    const refunded = Math.min(fresh.amountPaidCents, Math.max(fresh.amountRefundedCents + amount, sumRow?.total ?? 0));
    const [u] = await tx
      .update(bookings)
      .set({ amountRefundedCents: refunded, paymentStatus: refunded >= fresh.amountPaidCents ? "refunded" : "partially_refunded", updatedAt: new Date() })
      .where(eq(bookings.id, b.id))
      .returning();
    await logEvent(tx, b.id, "refunded", `Refunded ${(amount / 100).toFixed(2)} USD${reason ? ` — ${reason}` : ""}`, { public: true, actor: "admin" });
    return u;
  });
}

export async function setBookingStatus(bookingId: string, status: "completed" | "no_show" | "confirmed"): Promise<Booking> {
  const db = await getDb();
  const [u] = await db
    .update(bookings)
    .set({ status, updatedAt: new Date() })
    .where(and(eq(bookings.id, bookingId), inArray(bookings.status, ["confirmed", "completed", "no_show"])))
    .returning();
  if (!u) throw new BookingError("Can't change the status of this booking.", "policy");
  await logEvent(db, bookingId, status, status === "completed" ? "Session completed" : status === "no_show" ? "Marked as no-show" : "Re-opened", {
    actor: "admin",
    public: status === "completed",
  });
  return u;
}

/** Check-in (and its undo) is open on the business-local day of a confirmed booking. */
export function canCheckIn(b: { status: string; startAt: Date | string }, now = new Date()): boolean {
  return b.status === "confirmed" && localDateKey(new Date(b.startAt)) === localDateKey(now);
}

export async function setCheckedIn(bookingId: string, checkedIn: boolean): Promise<void> {
  const b = await getBooking(bookingId);
  if (!b) throw new BookingError("Booking not found", "not_found");
  if (!canCheckIn(b)) throw new BookingError("Check-in is only open on the day of a confirmed booking.", "policy");
  const db = await getDb();
  // Matching only the opposite state makes a double tap a no-op instead of a second timeline entry.
  const [u] = await db
    .update(bookings)
    .set({ checkedInAt: checkedIn ? new Date() : null, updatedAt: new Date() })
    .where(and(eq(bookings.id, b.id), eq(bookings.status, "confirmed"), checkedIn ? isNull(bookings.checkedInAt) : isNotNull(bookings.checkedInAt)))
    .returning({ id: bookings.id });
  if (u) await logEvent(db, b.id, checkedIn ? "checked_in" : "check_in_undone", checkedIn ? "Guest checked in" : "Check-in undone", { actor: "admin" });
}

export async function setDeliverable(
  bookingId: string,
  opts: { status: "none" | "in_progress" | "delivered"; url?: string | null; notifyCustomer?: boolean },
): Promise<Booking> {
  const db = await getDb();
  const [u] = await db
    .update(bookings)
    .set({ deliverableStatus: opts.status, deliverableUrl: opts.url ?? null, updatedAt: new Date() })
    .where(eq(bookings.id, bookingId))
    .returning();
  if (!u) throw new BookingError("Booking not found", "not_found");
  const msg =
    opts.status === "delivered" ? "Your track is ready to download" : opts.status === "in_progress" ? "Alex is finishing your track" : "Deliverable reset";
  await logEvent(db, bookingId, "deliverable", msg, { public: opts.status !== "none", actor: "admin" });
  if (opts.status === "delivered" && opts.url && opts.notifyCustomer !== false) await notify.sendDeliverableReady(bookingId);
  return u;
}

/** Admin "Resend confirmation". Stamps confirmationSentAt only when the email actually went out. */
export async function resendConfirmation(bookingId: string): Promise<{ sent: boolean; to: string }> {
  const b = await getBooking(bookingId);
  if (!b) throw new BookingError("Booking not found", "not_found");
  if (b.contactEmail.endsWith("@rawplanet.invalid")) throw new BookingError("This booking has no guest email.", "invalid");
  const status = await notify.tryBookingConfirmation(b.id, { skipDedupe: true });
  if (status !== "sent") return { sent: false, to: b.contactEmail };
  const db = await getDb();
  await db.update(bookings).set({ confirmationSentAt: new Date() }).where(eq(bookings.id, b.id));
  await logEvent(db, b.id, "email_sent", "Confirmation email re-sent", { actor: "admin" });
  return { sent: true, to: b.contactEmail };
}

export async function addInternalNote(bookingId: string, note: string): Promise<void> {
  const db = await getDb();
  const text = note.trim().slice(0, 2000);
  if (!text) return;
  await db
    .update(bookings)
    .set({ internalNotes: sql`case when ${bookings.internalNotes} = '' then ${text} else ${bookings.internalNotes} || E'\n\n' || ${text} end`, updatedAt: new Date() })
    .where(eq(bookings.id, bookingId));
  await logEvent(db, bookingId, "note", text, { actor: "admin" });
}

/**
 * Admin-created booking: phone/DM bookings, or mirroring an Airbnb/Viator
 * booking so it shows in reports. Airbnb bookings are already on Google
 * Calendar (Airbnb sync), so they are NOT pushed to Cal.com; everything else is.
 */
export async function createManualBooking(input: {
  experienceId: string;
  start: string;
  durationMinutes: number;
  guests: number;
  isPrivate?: boolean;
  contact: { name: string; email: string; phone?: string | null };
  source: BookingSource;
  totalCents?: number;
  amountPaidCents?: number;
  externalRef?: string | null;
  notes?: string;
  allowConflicts?: boolean;
  sendConfirmation?: boolean;
  language?: "en" | "es";
  occasion?: string | null;
}): Promise<Booking> {
  const db = await getDb();
  const [experience] = await db.select().from(experiences).where(eq(experiences.id, input.experienceId)).limit(1);
  if (!experience) throw new BookingError("Experience not found", "not_found");
  const start = new Date(input.start);
  const end = new Date(start.getTime() + input.durationMinutes * 60_000);
  const email = input.contact.email?.trim().toLowerCase() || `no-email+${Date.now()}@rawplanet.invalid`;
  const isPrivate = Boolean(input.isPrivate);

  const booking = await db.transaction(async (tx) => {
    await lockResource(tx, experience.resourceGroup);
    if (!input.allowConflicts) {
      const free = await isSlotFree(tx, {
        experience,
        start,
        durationMinutes: input.durationMinutes,
        guests: input.guests,
        isPrivate,
        skipNotice: true,
      });
      if (!free.ok) throw new BookingError(`That time conflicts with another booking or block (${free.reason}).`, "slot_unavailable");
    }
    const customerId = await upsertCustomer(tx, { ...input.contact, email, language: input.language });
    const paid = Math.max(0, input.amountPaidCents ?? 0);
    const total = Math.max(paid, input.totalCents ?? paid);
    const paymentStatus = total === 0 ? "not_required" : paid >= total ? "paid" : "unpaid";
    const [b] = await tx
      .insert(bookings)
      .values({
        code: newBookingCode(),
        experienceId: experience.id,
        customerId,
        status: "confirmed",
        paymentStatus,
        source: input.source,
        startAt: start,
        endAt: end,
        durationMinutes: input.durationMinutes,
        guests: input.guests,
        isPrivate,
        resourceGroup: experience.resourceGroup,
        contactName: input.contact.name,
        contactEmail: email,
        contactPhone: input.contact.phone ?? null,
        language: input.language ?? "en",
        internalNotes: input.notes ?? "",
        occasion: input.occasion ?? null,
        subtotalCents: total,
        totalCents: total,
        amountPaidCents: paid,
        externalRef: input.externalRef ?? null,
        manageToken: newToken(),
        confirmedAt: new Date(),
      })
      .returning();
    const note =
      total > paid
        ? `Added manually (${input.source}) — ${formatMoney(total - paid)} due on arrival`
        : `Added manually (${input.source})`;
    await logEvent(tx, b.id, "created", note, { actor: "admin" });
    return b;
  });

  let final = booking;
  if (experience.calEventTypeId && input.source !== "airbnb") {
    const [sibling] = await db
      .select({ id: bookings.id })
      .from(bookings)
      .where(
        and(
          ne(bookings.id, booking.id),
          eq(bookings.experienceId, booking.experienceId),
          eq(bookings.startAt, start),
          eq(bookings.endAt, end),
          eq(bookings.status, "confirmed"),
          isNotNull(bookings.calBookingUid),
        ),
      )
      .limit(1);
    if (!sibling) {
      try {
        const cal = await calCreateBooking({
          eventTypeId: experience.calEventTypeId,
          start,
          durationMinutes: input.durationMinutes,
          attendee: { name: booking.contactName, email: booking.contactEmail, phone: booking.contactPhone },
          metadata: { rpBookingId: booking.id, rpCode: booking.code, source: input.source },
        });
        if (cal) [final] = await db.update(bookings).set({ calBookingUid: cal.uid }).where(eq(bookings.id, booking.id)).returning();
      } catch (err) {
        await logEvent(db, booking.id, "calendar_error", `Couldn't add to Cal.com: ${String(err)}`);
      }
    }
  }
  if (input.sendConfirmation && input.contact.email) {
    const status = await notify.tryBookingConfirmation(booking.id);
    if (status === "sent") {
      await db.update(bookings).set({ confirmationSentAt: new Date() }).where(eq(bookings.id, booking.id));
    }
  }
  return final;
}

/** Record an offline payment (cash, Venmo, Zelle, etc.) against an unpaid or partially paid booking. */
export async function recordManualPayment(
  bookingId: string,
  opts?: { amountCents?: number; method?: string | null },
): Promise<Booking> {
  const db = await getDb();
  const b = await getBooking(bookingId);
  if (!b) throw new BookingError("Booking not found", "not_found");
  if (b.status === "cancelled" || b.status === "expired" || b.status === "pending_payment") {
    throw new BookingError("Only confirmed or completed bookings can be marked paid.", "policy");
  }
  const owed = Math.max(0, b.totalCents - b.amountPaidCents);
  if (owed <= 0) throw new BookingError("This booking is already paid in full.", "payment");
  const addCents = opts?.amountCents != null ? Math.min(owed, Math.round(opts.amountCents)) : owed;
  if (addCents <= 0) throw new BookingError("Enter a payment amount above $0.", "payment");
  const nextPaid = b.amountPaidCents + addCents;
  const nextStatus = nextPaid >= b.totalCents ? "paid" : "unpaid";
  const [u] = await db
    .update(bookings)
    .set({ amountPaidCents: nextPaid, paymentStatus: nextStatus, updatedAt: new Date() })
    .where(and(eq(bookings.id, b.id), eq(bookings.amountPaidCents, b.amountPaidCents)))
    .returning();
  if (!u) throw new BookingError("Payment was just updated. Refresh and check the balance.", "payment");
  const via = opts?.method?.trim() ? ` (${opts.method.trim()})` : "";
  await logEvent(db, b.id, "payment_recorded", `Recorded payment of ${formatMoney(addCents)}${via}`, { actor: "admin" });
  return u;
}

/* ------------------------------------------------------------------ */
/* Waitlist                                                              */
/* ------------------------------------------------------------------ */

export async function notifyWaitlistForDate(experienceId: string | null, dateKey: string, resourceGroup?: string): Promise<void> {
  try {
    if (dateKey < todayKey()) return;
    const db = await getDb();
    let group = resourceGroup;
    if (!group && experienceId) {
      const [exp] = await db.select({ g: experiences.resourceGroup }).from(experiences).where(eq(experiences.id, experienceId)).limit(1);
      group = exp?.g;
    }
    const exps = experienceId && !group
      ? await db.select().from(experiences).where(and(eq(experiences.id, experienceId), eq(experiences.active, true)))
      : group
        ? await db.select().from(experiences).where(and(eq(experiences.resourceGroup, group), eq(experiences.active, true)))
        : await db.select().from(experiences).where(eq(experiences.active, true));
    if (!exps.length) return;

    const expById = new Map(exps.map((e) => [e.id, e]));
    const rows = await db
      .select()
      .from(waitlist)
      .where(and(inArray(waitlist.experienceId, [...expById.keys()]), eq(waitlist.date, dateKey), isNull(waitlist.notifiedAt)));
    if (!rows.length) return;

    const availCache = new Map<string, boolean>();
    for (const w of rows) {
      const exp = expById.get(w.experienceId);
      if (!exp) continue;
      const cacheKey = `${exp.id}:${w.guests}`;
      let hasOpening = availCache.get(cacheKey);
      if (hasOpening === undefined) {
        if (!exp.durationOptions.length) {
          availCache.set(cacheKey, false);
          continue;
        }
        const minDuration = Math.min(...exp.durationOptions.map((d) => d.minutes));
        const { days } = await getAvailability({
          experience: exp,
          fromKey: dateKey,
          toKey: dateKey,
          durationMinutes: minDuration,
          guests: w.guests,
        });
        hasOpening = days.some((d) => d.slots.some((s) => s.available));
        availCache.set(cacheKey, hasOpening);
      }
      if (!hasOpening) continue;
      // Claim first so concurrent cancellations/expirations can never double-email the same waitlisted guest.
      const claimedAt = new Date();
      const [claimed] = await db
        .update(waitlist)
        .set({ notifiedAt: claimedAt })
        .where(and(eq(waitlist.id, w.id), isNull(waitlist.notifiedAt)))
        .returning({ id: waitlist.id });
      if (!claimed) continue;
      const status = await notify.tryWaitlistOpening(w.id);
      if (status !== "sent") {
        await db
          .update(waitlist)
          .set({ notifiedAt: null })
          .where(and(eq(waitlist.id, w.id), eq(waitlist.notifiedAt, claimedAt)));
      }
    }
  } catch (err) {
    console.error("[waitlist] notify failed", err);
  }
}
