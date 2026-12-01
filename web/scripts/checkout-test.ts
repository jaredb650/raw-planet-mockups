/**
 * A $5 experience for testing checkout with real money, without it showing on the site.
 *
 *   npm run checkout:test -- create          # add it (or show the one that exists) and print its booking link
 *   npm run checkout:test -- status          # the link, and every booking made on it
 *   npm run checkout:test -- remove          # delete it and its bookings once the money is back
 *   npm run checkout:test -- remove --force  # delete even if a booking still holds money
 *   DATABASE_URL="postgres://…" npm run checkout:test -- …   # against production
 *
 * The experience is live but link-only (`unlisted` in its stored metadata): /book/<slug> works, and no menu,
 * page or sitemap lists it. It shares the host's calendar like a real session, so its start times sit before
 * the studio opens and a test booking can't take a slot a guest could want.
 *
 * `remove` leaves Stripe alone. The charge and its refund stay in the Stripe dashboard; only this site's
 * records of the test go. Without DATABASE_URL it uses the local PGlite database, so stop `next dev` first.
 */
import { and, eq, gte, inArray, like, notExists, sql } from "drizzle-orm";
import { createDb, type DB } from "../src/lib/db";
import * as s from "../src/lib/db/schema";
import { EXPERIENCE_META_PREFIX, resolveExperienceMeta } from "../src/lib/experience-meta";
import { formatMoney } from "../src/lib/money";

const SLUG_PREFIX = "checkout-test-";
const PRICE_CENTS = 500;
const MINUTES = 30;
// Real sessions start at 10:00. These end by 09:30.
const HOURS = { start: "07:00", end: "09:00" };

const metaKey = (id: string) => `${EXPERIENCE_META_PREFIX}${id}`;
const site = () => (process.env.NEXT_PUBLIC_SITE_URL ?? (process.env.DATABASE_URL ? "https://rawplanetexperiences.com" : "http://localhost:3000")).replace(/\/$/, "");
const link = (slug: string) => `${site()}/book/${slug}`;

/** Test experiences: the slug prefix alone could match one the host named that way, so the link-only mark is required too. */
async function findTests(db: DB) {
  const rows = await db.select().from(s.experiences).where(like(s.experiences.slug, `${SLUG_PREFIX}%`));
  if (!rows.length) return [];
  const metas = await db.select().from(s.settings).where(inArray(s.settings.key, rows.map((r) => metaKey(r.id))));
  return rows.filter((r) => resolveExperienceMeta(r.slug, metas.find((m) => m.key === metaKey(r.id))?.value as object | undefined).unlisted);
}

const bookingsOf = (db: DB, experienceIds: string[]) =>
  db.select().from(s.bookings).where(inArray(s.bookings.experienceId, experienceIds)).orderBy(s.bookings.createdAt);

/** Money or gift-card balance this booking still holds, in cents. */
function held(b: s.Booking): number {
  const open = b.status === "pending_payment" || b.status === "confirmed" || b.status === "completed";
  return b.amountPaidCents - b.amountRefundedCents + (open ? b.giftCardCents : 0);
}

function describe(b: s.Booking): string {
  const money =
    b.amountPaidCents > 0
      ? `paid ${formatMoney(b.amountPaidCents)}, refunded ${formatMoney(b.amountRefundedCents)}`
      : b.giftCardCents > 0
        ? `gift card ${formatMoney(b.giftCardCents)}`
        : "nothing paid";
  return `  ${b.code}  ${b.status.padEnd(15)} ${money}  (${b.contactEmail})`;
}

async function create(db: DB) {
  const [existing] = await findTests(db);
  if (existing) {
    console.log(`Already there: ${existing.name}\n${link(existing.slug)}`);
    return;
  }
  // Not guessable, so a stranger can't stumble on a $5 "session".
  const slug = SLUG_PREFIX + Math.random().toString(36).slice(2, 8).padEnd(6, "0");
  const [{ top }] = await db.select({ top: sql<number>`coalesce(max(${s.experiences.sortOrder}), 0)::int` }).from(s.experiences);
  await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(s.experiences)
      .values({
        slug,
        name: "Checkout test",
        shortName: "Checkout test",
        summary: "An internal payment test. This is not a real session.",
        theme: "production",
        pricingMode: "per_session",
        durationOptions: [{ minutes: MINUTES, priceCents: PRICE_CENTS }],
        minGuests: 1,
        maxGuests: 1,
        schedule: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [String(d), [HOURS]])),
        slotStepMinutes: MINUTES,
        leadTimeHours: 0,
        maxAdvanceDays: 30,
        // Cancelling from the guest's own link always gives the full refund, which is what the test checks.
        cancellationHours: 0,
        active: true,
        sortOrder: top + 1,
      })
      .returning({ id: s.experiences.id });
    await tx.insert(s.settings).values({ key: metaKey(row.id), value: { unlisted: true, customized: true } });
  });
  console.log(`Created “Checkout test”: ${formatMoney(PRICE_CENTS)}, ${MINUTES} minutes, 1 guest.\n${link(slug)}`);
}

async function status(db: DB) {
  const tests = await findTests(db);
  if (!tests.length) return console.log("No checkout test experience.");
  for (const t of tests) console.log(`${t.name}  ${link(t.slug)}`);
  const rows = await bookingsOf(db, tests.map((t) => t.id));
  console.log(rows.length ? `Bookings:\n${rows.map(describe).join("\n")}` : "No bookings yet.");
}

async function remove(db: DB, force: boolean) {
  const tests = await findTests(db);
  if (!tests.length) return console.log("No checkout test experience. Nothing to remove.");
  const ids = tests.map((t) => t.id);
  const rows = await bookingsOf(db, ids);
  if (rows.length) console.log(`Bookings:\n${rows.map(describe).join("\n")}`);
  const stuck = rows.filter((b) => held(b) > 0 || b.status === "pending_payment");
  if (stuck.length && !force) {
    throw new Error(
      `Not removed: ${stuck.map((b) => b.code).join(", ")} still ${stuck.length === 1 ? "holds" : "hold"} money or an open checkout. ` +
        "Cancel or refund in Admin → Bookings first (an open checkout expires by itself in about 30 minutes), or pass --force to delete anyway.",
    );
  }

  const bookingIds = rows.map((b) => b.id);
  const customerIds = [...new Set(rows.map((b) => b.customerId).filter((c): c is string => Boolean(c)))];
  const since = new Date(Math.min(...tests.map((t) => t.createdAt.getTime())));
  const gone = await db.transaction(async (tx) => {
    if (bookingIds.length) {
      await tx.delete(s.emailLog).where(inArray(s.emailLog.bookingId, bookingIds));
      await tx.delete(s.reviews).where(inArray(s.reviews.bookingId, bookingIds));
      // Events, add-ons, refunds and signed releases go with the booking.
      await tx.delete(s.bookings).where(inArray(s.bookings.id, bookingIds));
    }
    // Guests the test itself created. Anyone who was a customer before, or has another booking, stays.
    const customers = customerIds.length
      ? await tx
          .delete(s.customers)
          .where(
            and(
              inArray(s.customers.id, customerIds),
              gte(s.customers.createdAt, since),
              notExists(tx.select({ one: sql`1` }).from(s.bookings).where(eq(s.bookings.customerId, s.customers.id))),
            ),
          )
          .returning({ id: s.customers.id })
      : [];
    await tx.delete(s.settings).where(inArray(s.settings.key, ids.map(metaKey)));
    await tx.delete(s.experiences).where(inArray(s.experiences.id, ids));
    return { customers: customers.length };
  });
  console.log(`Removed the checkout test experience, ${rows.length} booking(s) and ${gone.customers} test customer record(s). Stripe keeps its own record of the charge and refund.`);
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  const db = await createDb();
  console.log(`Database: ${process.env.DATABASE_URL ? "DATABASE_URL" : "local PGlite"}`);
  if (command === "create") await create(db);
  else if (command === "status") await status(db);
  else if (command === "remove") await remove(db, rest.includes("--force"));
  else throw new Error("Usage: npm run checkout:test -- create | status | remove [--force]");
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
