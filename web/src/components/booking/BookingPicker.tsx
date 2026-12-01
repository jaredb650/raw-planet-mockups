"use client";

import Link from "next/link";
import { useId, useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import type { PublicExperience } from "@/lib/queries/public";
import { BUSINESS } from "@/lib/config";
import { isInquiryOnly } from "@/lib/experience-meta";
import { formatMoney } from "@/lib/money";
import { fmtTimeRange } from "@/lib/time";
import { addDays, addMonths, monthOf, shortDate, todayKey, type MonthKey } from "./dates";
import { dayState, useAvailability } from "./useAvailability";
import { MonthCalendar } from "./MonthCalendar";
import { SlotPicker } from "./SlotPicker";
import { GuestStepper } from "./GuestStepper";
import { WaitlistForm } from "./WaitlistForm";
import { AskAboutDates } from "./AskAboutDates";
import {
  cancellationLine,
  clampGuests,
  defaultGuests,
  displayQuote,
  durationChip,
  fromPriceLabel,
  groupHint,
  guestsLabel,
  minGuestsFor,
  privateRateOf,
  slotPriceCopy,
  sortedDurations,
  themeOf,
} from "./format";
import styles from "./booking.module.css";

export type BookingPickerProps = {
  experiences: PublicExperience[];
  initialSlug?: string;
  compact?: boolean;
  initialDate?: string;
  initialDuration?: number;
  initialGuests?: number;
  initialPrivate?: boolean;
  /** Banner above the picker, e.g. "Your spot was released". */
  notice?: ReactNode;
  /** Label of the continue button. */
  ctaLabel?: string;
};

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Experience tabs → month calendar → session type → start times → guests → continue.
 * Picks the first open day automatically and skips ahead to the next month
 * when the current one is fully booked. Continue goes to /book/[slug].
 * An experience whose online booking is switched off shows an "ask about dates" form in place of all that.
 */
export function BookingPicker({
  experiences,
  initialSlug,
  compact = false,
  initialDate,
  initialDuration,
  initialGuests,
  initialPrivate = false,
  notice,
  ctaLabel = "Continue",
}: BookingPickerProps) {
  const uid = useId();
  const list = useMemo(() => {
    if (compact && initialSlug) {
      const only = experiences.filter((e) => e.slug === initialSlug);
      if (only.length) return only;
    }
    return experiences;
  }, [experiences, compact, initialSlug]);

  const today = todayKey();
  const first = list.find((e) => e.slug === initialSlug) ?? list[0];
  const [slug, setSlug] = useState(first?.slug ?? "");
  const exp = list.find((e) => e.slug === slug) ?? first;

  const [isPrivate, setIsPrivate] = useState(() => Boolean(initialPrivate && first && privateRateOf(first)));
  const [duration, setDuration] = useState(() => {
    if (!first) return 0;
    const opts = sortedDurations(first);
    return opts.some((o) => o.minutes === initialDuration) ? initialDuration! : opts[0].minutes;
  });
  const [guests, setGuests] = useState(() => {
    if (!first) return 1;
    const priv = Boolean(initialPrivate && privateRateOf(first));
    return initialGuests ? clampGuests(first, initialGuests, priv) : defaultGuests(first, priv);
  });
  const validInitial = initialDate && DATE_RE.test(initialDate) && initialDate >= today ? initialDate : null;
  const [month, setMonth] = useState<MonthKey>(monthOf(validInitial ?? today));
  const [pickedDate, setPickedDate] = useState<string | null>(validInitial);
  const [pickedStart, setPickedStart] = useState<string | null>(null);

  // Auto-advance past fully closed months, but only until the guest navigates themselves.
  const [auto, setAuto] = useState({ hops: 0, navigated: Boolean(validInitial) });

  const minMonth = monthOf(today);
  const maxMonth = exp ? monthOf(addDays(today, exp.maxAdvanceDays)) : minMonth;
  const privateRate = exp ? privateRateOf(exp) : null;
  const effectivePrivate = Boolean(isPrivate && privateRate);

  // Dates aren't set for this one yet: no calendar to load, guests ask instead.
  const inquiryOnly = exp ? isInquiryOnly(exp) : false;
  const avail = useAvailability({ slug: inquiryOnly ? null : (exp?.slug ?? null), duration, month, isPrivate: effectivePrivate });
  const loading = avail.status === "loading" || avail.status === "idle";

  // Adjusting state during render (not in an effect) so the skip happens before paint.
  if (avail.status === "ready" && !auto.navigated && auto.hops < 3 && month < maxMonth) {
    const anyOpen = Object.values(avail.days).some((d) => dayState(d) !== "unavailable");
    if (!anyOpen) {
      setAuto({ ...auto, hops: auto.hops + 1 });
      setMonth(addMonths(month, 1));
    }
  }

  // Derived selection: keep the guest's pick while it's still valid, otherwise the first open day.
  const sortedDays = Object.keys(avail.days).sort();
  const pickedState = pickedDate && monthOf(pickedDate) === month ? dayState(avail.days[pickedDate]) : "unavailable";
  const date =
    avail.status === "ready"
      ? pickedState !== "unavailable"
        ? pickedDate
        : (sortedDays.find((k) => dayState(avail.days[k]) === "available") ?? null)
      : pickedDate && monthOf(pickedDate) === month
        ? pickedDate
        : null;
  const day = date ? avail.days[date] : undefined;
  const state = day ? dayState(day) : "unavailable";
  const start = pickedStart && day?.slots.some((s) => s.start === pickedStart && s.available) ? pickedStart : null;
  const startSlot = start ? day?.slots.find((s) => s.start === start) : undefined;
  // A session other guests already joined only has its remaining seats to offer.
  const seatsOf = (iso: string | null) => (iso ? day?.slots.find((s) => s.start === iso)?.seatsLeft : undefined);

  if (!exp) return <p className="muted">No experiences are open for booking right now.</p>;

  const theme = themeOf(exp);
  const durations = sortedDurations(exp);
  const quote = displayQuote(exp, duration, guests, startSlot?.adjustPercent, effectivePrivate);
  // When any open time today differs from list price, every time shows its real price up front.
  const openSlots = day?.slots.filter((s) => s.available) ?? [];
  const priced = openSlots.some((s) => s.adjustPercent);
  const copy = slotPriceCopy(guests);
  const slotSubtotal = (adjustPercent?: number) =>
    displayQuote(exp, duration, guests, adjustPercent, effectivePrivate)?.subtotalCents ?? null;
  const fromCents = priced && !start ? Math.min(...openSlots.map((s) => slotSubtotal(s.adjustPercent) ?? Infinity)) : null;

  function selectExperience(next: PublicExperience) {
    if (next.slug === slug) return;
    setSlug(next.slug);
    const nextPrivate = Boolean(isPrivate && privateRateOf(next));
    if (nextPrivate !== isPrivate) setIsPrivate(nextPrivate);
    const opts = sortedDurations(next);
    if (!opts.some((o) => o.minutes === duration)) setDuration(opts[0].minutes);
    const min = minGuestsFor(next, nextPrivate);
    setGuests((g) => (g < min || g > next.maxGuests ? defaultGuests(next, nextPrivate) : g));
    setPickedStart(null);
    setAuto({ hops: 0, navigated: Boolean(pickedDate) });
  }

  function setSessionPrivate(nextPrivate: boolean) {
    if (nextPrivate === effectivePrivate) return;
    setIsPrivate(nextPrivate);
    const min = minGuestsFor(exp, nextPrivate);
    setGuests((g) => (g < min ? min : Math.min(exp.maxGuests, g)));
    setPickedStart(null);
  }

  function onTabKey(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    let n = i;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") n = (i + 1) % list.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") n = (i - 1 + list.length) % list.length;
    else if (e.key === "Home") n = 0;
    else if (e.key === "End") n = list.length - 1;
    else return;
    e.preventDefault();
    selectExperience(list[n]);
    document.getElementById(`${uid}-tab-${list[n].slug}`)?.focus();
  }

  const timeText = startSlot ? fmtTimeRange(startSlot.start, startSlot.end) : null;
  const modePrefix = effectivePrivate ? "Private · " : "";
  let summary: string;
  if (!date) summary = loading ? "Finding open times…" : "Choose a day, then a time.";
  else if (state === "full")
    summary = effectivePrivate
      ? `${shortDate(date)} has no open private slots. Try Shared, another day, or join the waitlist.`
      : `${shortDate(date)} is fully booked. Join the waitlist or pick another day.`;
  else if (!start) summary = `${modePrefix}${exp.shortName}, ${shortDate(date)}. Now pick a time.`;
  else summary = `${modePrefix}${exp.shortName}, ${shortDate(date)}, ${timeText}, ${guestsLabel(guests)}`;

  const href =
    date && start
      ? `/book/${exp.slug}?${new URLSearchParams({
          date,
          start,
          duration: String(duration),
          guests: String(guests),
          ...(effectivePrivate ? { private: "1" } : {}),
        })}`
      : null;

  const multi = list.length > 1;
  const panelId = `${uid}-panel`;

  return (
    <div className={styles.root} data-theme={theme} data-compact={compact || undefined}>
      {notice ? <div className={`notice notice--warning ${styles.banner}`}>{notice}</div> : null}
      {multi ? (
        <div className={styles.tabs} role="tablist" aria-label="Experience">
          {list.map((e, i) => (
            <button
              key={e.slug}
              id={`${uid}-tab-${e.slug}`}
              type="button"
              role="tab"
              data-theme={themeOf(e)}
              className={styles.tab}
              aria-selected={e.slug === exp.slug}
              aria-controls={panelId}
              tabIndex={e.slug === exp.slug ? 0 : -1}
              onClick={() => selectExperience(e)}
              onKeyDown={(ev) => onTabKey(ev, i)}
            >
              <span>
                {e.shortName}
                <small>
                  {isInquiryOnly(e) ? "Ask about dates" : fromPriceLabel(e)}
                  {e.isPlaceholder ? (
                    <>
                      {" "}
                      <span className="tag-ph">to confirm</span>
                    </>
                  ) : null}
                </small>
              </span>
              <span className={styles.sw} aria-hidden="true" />
            </button>
          ))}
        </div>
      ) : (
        <div className={styles.single}>
          <div>
            <strong>{exp.shortName}</strong>
            <span className="muted small">
              {" "}
              · {fromPriceLabel(exp)}
            </span>
          </div>
          {exp.isPlaceholder ? <span className="tag-ph">details to confirm</span> : null}
        </div>
      )}

      <div
        className={styles.body}
        id={panelId}
        role={multi ? "tabpanel" : undefined}
        aria-labelledby={multi ? `${uid}-tab-${exp.slug}` : undefined}
      >
        {inquiryOnly ? (
          <AskAboutDates key={exp.slug} experience={exp} />
        ) : (
          <>
            <MonthCalendar
              month={month}
              minMonth={minMonth}
              maxMonth={maxMonth}
              onMonthChange={(m) => {
                setAuto((a) => ({ ...a, navigated: true }));
                setMonth(m);
                setPickedStart(null);
              }}
              selected={date}
              onSelect={(k) => {
                setPickedDate(k);
                setPickedStart(null);
              }}
              days={avail.days}
              loading={loading}
              today={today}
            />

            <div className={styles.side}>
              {privateRate ? (
                <div>
                  <h4 className={styles.sideTitle} id={`${uid}-mode`}>
                    Session type
                  </h4>
                  <div className={styles.modeGrid} role="group" aria-labelledby={`${uid}-mode`}>
                    <button
                      type="button"
                      className={styles.modeBtn}
                      aria-pressed={!effectivePrivate}
                      onClick={() => setSessionPrivate(false)}
                    >
                      <span>Shared</span>
                      <span className={styles.modeRate}>{fromPriceLabel(exp)}</span>
                      <small>May include other guests</small>
                    </button>
                    <button
                      type="button"
                      className={styles.modeBtn}
                      aria-pressed={effectivePrivate}
                      onClick={() => setSessionPrivate(true)}
                    >
                      <span>Private</span>
                      <span className={styles.modeRate}>From {formatMoney(privateRate)}</span>
                      <small>Entire studio to yourselves</small>
                    </button>
                  </div>
                  {effectivePrivate ? (
                    <p className={styles.modeNote}>
                      Reserves the whole slot exclusively for your group. Only open times with no other bookings are shown.
                    </p>
                  ) : null}
                </div>
              ) : null}

              {durations.length > 1 ? (
                <div>
                  <h4 className={styles.sideTitle} id={`${uid}-dur`}>
                    How long?
                  </h4>
                  <div className={styles.chips} role="group" aria-labelledby={`${uid}-dur`}>
                    {durations.map((o) => {
                      const c = durationChip(exp, o.minutes, effectivePrivate);
                      return (
                        <button
                          key={o.minutes}
                          type="button"
                          className={styles.chip}
                          aria-pressed={o.minutes === duration}
                          onClick={() => {
                            setDuration(o.minutes);
                            setPickedStart(null);
                          }}
                        >
                          {c.title}
                          <small>{c.price}</small>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {avail.status === "error" ? (
                <div className="notice notice--danger" role="alert">
                  {avail.error}{" "}
                  <button type="button" className={`link ${styles.linkBtn}`} onClick={avail.reload}>
                    Try again
                  </button>
                </div>
              ) : null}
              {avail.calendarError ? (
                <p className={`notice ${styles.softNotice}`}>
                  We couldn&rsquo;t double-check the live calendar just now. We confirm your time again at checkout.
                </p>
              ) : null}

              {date && state === "full" ? (
                <WaitlistForm key={`${exp.slug}-${date}`} experience={exp.slug} date={date} guests={guests} />
              ) : (
                <SlotPicker
                  slots={day?.slots ?? []}
                  selected={start}
                  onSelect={(iso) => {
                    setPickedStart(iso);
                    const left = seatsOf(iso);
                    if (!effectivePrivate && left && guests > left) setGuests(left);
                  }}
                  loading={loading}
                  priceOf={
                    priced
                      ? (s) => {
                          const cents = slotSubtotal(s.adjustPercent);
                          return cents === null ? null : { price: formatMoney(cents), label: (s.adjustPercent ?? 0) < 0 ? copy.offPeak : undefined };
                        }
                      : undefined
                  }
                  priceNote={priced ? copy.note : undefined}
                  emptyText={
                    avail.status === "ready" && !date
                      ? effectivePrivate
                        ? "No open private times this month. Try Shared or check next month."
                        : "No open times this month. Try the next one."
                      : "Pick a day on the calendar to see what's open."
                  }
                />
              )}

              <GuestStepper
                value={guests}
                min={minGuestsFor(exp, effectivePrivate)}
                max={effectivePrivate ? exp.maxGuests : Math.min(exp.maxGuests, startSlot?.seatsLeft ?? exp.maxGuests)}
                onChange={setGuests}
                hint={
                  !effectivePrivate && startSlot?.seatsLeft
                    ? `${startSlot.seatsLeft} ${startSlot.seatsLeft === 1 ? "spot" : "spots"} left at this time`
                    : groupHint(exp, effectivePrivate)
                }
              />

              <div className={styles.summary} data-sticky={!compact || undefined}>
                <div className={styles.summaryLine} aria-live="polite">
                  {summary}
                </div>
                <div className={styles.total}>
                  <span>
                    {fromCents === null ? "Total" : "From"}
                    {quote && !priced ? (
                      effectivePrivate ? (
                        <small className="muted">
                          {" "}
                          {quote.privateBuyoutApplied
                            ? "Private buyout"
                            : exp.pricingMode === "per_person"
                              ? `${formatMoney((quote.baseCents - quote.extraTimeCents) / guests)} × ${guests} · Private`
                              : "Private session"}
                          {quote.extraTimeCents > 0 ? ` + ${formatMoney(quote.extraTimeCents)}` : ""}
                        </small>
                      ) : exp.pricingMode === "per_person" && (guests > 1 || quote.extraTimeCents > 0) ? (
                        <small className="muted">
                          {" "}
                          {formatMoney((quote.baseCents - quote.extraTimeCents) / guests)} × {guests}
                          {quote.extraTimeCents > 0 ? ` + ${formatMoney(quote.extraTimeCents)}` : ""}
                        </small>
                      ) : null
                    ) : null}
                  </span>
                  <strong className="tabular">{quote ? formatMoney(fromCents ?? quote.subtotalCents) : "—"}</strong>
                </div>
                {href ? (
                  <Link href={href} className={`btn btn--accent btn--block ${styles.cta}`}>
                    {ctaLabel}
                  </Link>
                ) : (
                  <button type="button" className={`btn btn--accent btn--block ${styles.cta}`} disabled>
                    {ctaLabel}
                  </button>
                )}
                <p className={styles.fine}>
                  {cancellationLine(exp)}
                  <span className={styles.fineMore}> You won&rsquo;t be charged until the next step. Secure payment by Stripe.</span>
                </p>
                <p className={styles.rating}>
                  <span aria-hidden="true">★</span> {BUSINESS.airbnbRating.score.toFixed(2)} from {BUSINESS.airbnbRating.count} Airbnb
                  reviews · <Link href="/gift-cards" className="link">Gift cards</Link>
                </p>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
