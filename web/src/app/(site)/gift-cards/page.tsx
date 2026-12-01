import type { Metadata } from "next";
import Link from "next/link";
import { GiftCardBalance, GiftCardForm } from "@/components/booking/GiftCardForm";
import styles from "@/components/booking/pages.module.css";
import { GIFT_CARD_MAX_CENTS, GIFT_CARD_MIN_CENTS } from "@/lib/giftcards";
import { formatMoney } from "@/lib/money";
import { getActiveExperiences } from "@/lib/queries/public";
import { getPagesContent } from "@/lib/site-content-view";
import { todayKey } from "@/lib/time";
import { pageOpenGraph } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Gift cards",
  description: "Give a music production, DJ or meditation experience in New York. Delivered by email, on the day you choose.",
  alternates: { canonical: "/gift-cards" },
  openGraph: pageOpenGraph("/gift-cards"),
};

export default async function GiftCardsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [sp, experiences, pages] = await Promise.all([searchParams, getActiveExperiences(), getPagesContent()]);
  const gc = pages.giftCards;
  // Presets anchored to real prices: one guest and two guests for the standard session.
  const anchor = experiences.find((e) => e.minGuests <= 2) ?? experiences[0];
  const base = anchor ? Math.min(...anchor.durationOptions.map((o) => o.priceCents)) : 15000;
  const hours = anchor ? Math.min(...anchor.durationOptions.map((o) => o.minutes)) / 60 : 2;
  const unit = anchor?.pricingMode === "per_session" ? "session" : "guest";
  const presets = [
    { cents: 10000, hint: "A little push" },
    { cents: base, hint: `1 ${unit}, ${hours} hours` },
    { cents: base * 2, hint: `2 ${unit}s, ${hours} hours` },
  ];
  const shown = presets.filter((p, i) => p.cents >= GIFT_CARD_MIN_CENTS && p.cents <= GIFT_CARD_MAX_CENTS && presets.findIndex((q) => q.cents === p.cents) === i);

  return (
    <section className={styles.page}>
      <div className="wrap">
        {sp.cancelled ? (
          <p className="notice notice--warning" role="status" style={{ marginBottom: 20 }}>
            No payment was taken. Try again whenever you&rsquo;re ready.
          </p>
        ) : null}
        <header className={styles.head} data-cms="pages.giftCards.header">
          {/* Left empty in the editor = left off the page; the page still keeps one main heading for screen readers. */}
          <div>
            {gc.eyebrow ? <p className="eyebrow">{gc.eyebrow}</p> : null}
            <h1 className={gc.title ? styles.title : "sr-only"}>{gc.title || "Gift cards"}</h1>
          </div>
          <p className="lede">
            {gc.lede ? `${gc.lede} ` : ""}From {formatMoney(GIFT_CARD_MIN_CENTS)}.
          </p>
        </header>
        <GiftCardForm presets={shown} minCents={GIFT_CARD_MIN_CENTS} maxCents={GIFT_CARD_MAX_CENTS} today={todayKey()} />

        <div className={styles.grid2} style={{ marginTop: 40 }}>
          <div className={styles.cardSoft}>
            <h2 className={styles.cardTitle}>Check a balance</h2>
            <GiftCardBalance />
          </div>
          <div className={styles.cardSoft} data-cms="pages.giftCards.time">
            {gc.giftTimeTitle ? <h2 className={styles.cardTitle}>{gc.giftTimeTitle}</h2> : null}
            {gc.giftTimeBody ? <p className="muted">{gc.giftTimeBody}</p> : null}
            <Link href="/book" className="btn btn--ghost btn--sm">
              Pick a time
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
