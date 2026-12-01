import type { Metadata } from "next";
import type { CSSProperties } from "react";
import Link from "next/link";
import { EventCard } from "@/components/site/EventCard";
import { ExperienceRows } from "@/components/site/ExperienceRow";
import { FaqList } from "@/components/site/FaqList";
import { resolveFaq } from "@/components/site/faq";
import { HomeBooking } from "@/components/site/HomeBooking";
import { JsonLd } from "@/components/site/JsonLd";
import { meditationReel } from "@/components/site/media";
import { MoodProvider } from "@/components/site/MoodContext";
import { ReelPlayer } from "@/components/site/ReelPlayer";
import { ReviewCard } from "@/components/site/ReviewCard";
import { pullQuote, reviewSourceLinkLabel } from "@/components/site/format";
import { businessJsonLd } from "@/components/site/schema";
import { SiteImage } from "@/components/site/SiteImage";
import { Stars } from "@/components/site/Stars";
import { PRIVATE_SESSION_CENTS } from "@/content/site";
import { BUSINESS } from "@/lib/config";
import { formatMoney } from "@/lib/money";
import { getActiveExperiences, getPublishedReviews, getRatingSummary, getUpcomingEvents } from "@/lib/queries/public";
import { getAllSiteContent } from "@/lib/site-content-view";
import styles from "./home.module.css";
import { pageOpenGraph } from "@/lib/seo";

export const metadata: Metadata = {
  title: { absolute: `${BUSINESS.name} · Music production, DJ & sound meditation in NYC` },
  description:
    "Music production, DJ and meditation experiences in New York City with producer Alex Gentil. Two hours, no experience needed, open to individual and group bookings.",
  alternates: { canonical: "/" },
  openGraph: pageOpenGraph("/"),
};

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const sp = await searchParams;
  const [experiences, rating, reviews, events, content] = await Promise.all([
    getActiveExperiences(),
    getRatingSummary(),
    getPublishedReviews({ limit: 12 }),
    getUpcomingEvents(3),
    getAllSiteContent(),
  ]);
  const { home, host, business, faq: faqContent } = content;
  const requested = typeof sp.experience === "string" ? sp.experience : undefined;
  const requestedSlug = experiences.find((e) => e.slug === requested)?.slug;
  const initialSlug = requestedSlug ?? experiences[0]?.slug ?? "";
  const faq = resolveFaq(experiences, faqContent.entries).filter((f) => f.home);
  const [lead, ...rest] = reviews;
  const leadQuote = lead ? pullQuote(lead.body) : null;
  const quotes = rest.slice(0, 4);
  const nameBySlug = Object.fromEntries(experiences.map((e) => [e.slug, e.shortName]));
  const privateRates = experiences
    .map((e) => ({ e, cents: e.meta ? e.meta.privateRateCents : (PRIVATE_SESSION_CENTS[e.theme] ?? null) }))
    .filter((x): x is { e: (typeof experiences)[number]; cents: number } => Boolean(x.cents && x.cents > 0));

  return (
    <MoodProvider items={experiences.map((e) => ({ slug: e.slug, theme: e.theme }))} initialSlug={initialSlug} initialPicked={Boolean(requestedSlug)}>
      <JsonLd data={businessJsonLd(rating, home.heroMainPhoto.src, business, host.fullName || host.name)} />

      {/*
       * Order is the sales funnel: what it is → pick a time → proof for the unconvinced → objections →
       * other ways to buy → the free community meetups (a different audience, so last).
       */}
      {/* Hero */}
      <section data-band="purple" className={styles.hero} aria-labelledby="hero-title" data-cms="home.hero">
        <div className={styles.heroBgWrap}>
          <SiteImage
            src={home.heroMainPhoto.src}
            alt={home.heroMainPhoto.alt}
            preload
            sizes="100vw"
            className={styles.heroBg}
            style={
              {
                ...(home.heroMainPhoto.objectPosition ? { "--pos": home.heroMainPhoto.objectPosition } : {}),
                ...(home.heroMainPhoto.mobileObjectPosition ? { "--pos-m": home.heroMainPhoto.mobileObjectPosition } : {}),
              } as CSSProperties
            }
          />
          <div className={styles.heroScrim} aria-hidden="true" />
        </div>
        <div className={`wrap ${styles.heroInner}`}>
          <div className={styles.heroCopy}>
            <h1 id="hero-title" className={styles.heroTitle}>
              <span>{home.heroTitle}</span>{" "}
              {home.heroTitleAccent ? <span className={styles.heroTitleAccent}>{home.heroTitleAccent}</span> : null}
            </h1>
            <div className={styles.heroCtas}>
              <a href="#book" className="btn btn--accent">
                {home.heroPrimaryCta}
              </a>
            </div>
            <dl className={styles.heroMeta}>
              <div>
                <dt className="sr-only">Rating</dt>
                <dd>
                  <strong className="tabular">{rating.score.toFixed(2)}</strong>
                  <Stars value={rating.score} size={14} />
                  <span>from {rating.count} ratings</span>
                </dd>
              </div>
              <div>
                <dt className="sr-only">Length</dt>
                <dd>
                  <strong>{home.heroStatLengthValue}</strong>
                  <span>{home.heroStatLengthLabel}</span>
                </dd>
              </div>
              <div>
                <dt className="sr-only">Languages</dt>
                <dd>
                  <strong>{home.heroStatLangValue}</strong>
                  <span>{home.heroStatLangLabel}</span>
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      {/* Experiences */}
      <section data-band="orange" className={styles.exps} id="experiences" aria-labelledby="exps-title">
        <div className="wrap">
          <div className={styles.expsHead} data-cms="home.experiences">
            <h2 id="exps-title">
              {home.experiencesTitle}{" "}
              {home.experiencesTitleAccent ? <span className="tt">{home.experiencesTitleAccent}</span> : null}
            </h2>
          </div>
          <ExperienceRows experiences={experiences} pickable />
        </div>
      </section>

      {/* Booking */}
      <section data-band="green" className={styles.book} id="book" aria-labelledby="book-title">
        <div className="wrap">
          <div className={styles.head} data-cms="home.booking">
            <div>
              <h2 id="book-title">
                {home.bookingTitle}{" "}
                {home.bookingTitleAccent ? <span className="tt">{home.bookingTitleAccent}</span> : null}
              </h2>
            </div>
            <p>{home.bookingIntro}</p>
          </div>
          <HomeBooking experiences={experiences} />
        </div>
      </section>

      {/* Reviews */}
      <section data-band="purple" className={styles.reviews} id="reviews" aria-labelledby="reviews-title" data-cms="home.reviews">
        <div className="wrap">
          <div className={styles.head}>
            <div className={styles.reviewsTitle}>
              <h2 id="reviews-title">
                {home.reviewsTitle}{" "}
                {home.reviewsTitleAccent ? <span className="tt">{home.reviewsTitleAccent}</span> : null}
              </h2>
              <Link href="/reviews" className="btn btn--ghost btn--sm">
                Read all reviews
              </Link>
            </div>
            <div className={styles.score}>
              <strong className="tabular">{rating.score.toFixed(2)}</strong>
              <span>
                <Stars value={rating.score} size={18} />
                <br />
                out of 5 from {rating.count} ratings
              </span>
            </div>
          </div>
          {lead && leadQuote ? (
            <figure className={styles.leadQuote}>
              <blockquote>
                <p>&ldquo;{leadQuote.text}&rdquo;</p>
              </blockquote>
              <figcaption>
                {lead.name}
                {lead.location ? <span>, {lead.location}</span> : null}
                {leadQuote.trimmed ? (
                  <>
                    {" "}
                    <Link href={`/reviews#review-${lead.id}`} className={`link ${styles.fullReview}`}>
                      Read the full review
                    </Link>
                  </>
                ) : null}
                {lead.sourceUrl ? (
                  <>
                    {" "}
                    <a href={lead.sourceUrl} target="_blank" rel="noopener noreferrer" className={`link ${styles.fullReview}`}>
                      {reviewSourceLinkLabel(lead.source)}
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  </>
                ) : null}
              </figcaption>
            </figure>
          ) : null}
          <div className={styles.reviewsGrid}>
            <div className={styles.quotes}>
              {quotes.map((r) => (
                <ReviewCard key={r.id} review={r} experienceName={r.experienceSlug ? nameBySlug[r.experienceSlug] : undefined} showStars={false} />
              ))}
            </div>
            {meditationReel ? (
              <div className={styles.reelCol} data-theme="wellness">
                <p className="eyebrow">{home.reelEyebrow}</p>
                <ReelPlayer video={meditationReel} title="Meditation Experience: a look inside a session" />
                <p className={styles.reelNote}>
                  {home.reelNote}{" "}
                  <Link href="/experiences/sound-meditation" className="link">
                    Explore
                  </Link>
                </p>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* Host */}
      <section data-band="sand" className={styles.host} id="alex" aria-labelledby="alex-title" data-cms="host.profile">
        <div className={`wrap ${styles.hostGrid}`}>
          <div className={styles.hostPhoto}>
            <div className={styles.hostImg}>
              <SiteImage
                src={host.photo.src}
                alt={host.photo.alt}
                sizes="(max-width: 980px) 92vw, 560px"
                className={styles.cover}
                style={{ objectPosition: host.photo.objectPosition || "28% 50%" }}
              />
            </div>
          </div>
          <div>
            {host.eyebrow ? <p className="eyebrow">{host.eyebrow}</p> : null}
            <h2 id="alex-title" className={styles.hostTitle}>
              {host.intro}
            </h2>
            {host.paragraphs.map((p, idx) => (
              <p key={`${idx}-${p.slice(0, 20)}`}>{p}</p>
            ))}
            {host.credits.length ? (
              <dl className={styles.credits}>
                {host.credits.map((c, idx) => (
                  <div key={`${idx}-${c.label}`}>
                    <dt>{c.label}</dt>
                    <dd>{c.value}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            <Link href="/about" className="link">
              {host.moreLinkLabel}
            </Link>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section data-band="orange" className={styles.faq} id="faq" aria-labelledby="faq-title" data-cms="home.faq">
        <div className={`wrap ${styles.faqGrid}`}>
          <div>
            <h2 id="faq-title">
              {home.faqTitle}{" "}
              {home.faqTitleAccent ? <span className="tt">{home.faqTitleAccent}</span> : null}
            </h2>
            <p className="muted">
              Can&rsquo;t find yours? <Link href="/faq" className="link">See all questions</Link> or{" "}
              <Link href="/contact" className="link">ask us</Link>.
            </p>
          </div>
          <FaqList items={faq} />
        </div>
      </section>

      {/* Gifts & groups */}
      <section data-band="sand" className={styles.extras} aria-label="Gift cards and groups" data-cms="home.extras">
        <div className={`wrap ${styles.extrasGrid}`}>
          <div className={`${styles.extra} ${styles.extraGift}`}>
            <div>
              <h3>{home.giftTitle}</h3>
              <p>{home.giftBody}</p>
            </div>
            <div className={styles.extraFoot}>
              {home.giftChips.length ? (
                <ul className={styles.chips} aria-label="Gift card features">
                  {home.giftChips.map((chip) => (
                    <li key={chip}>{chip}</li>
                  ))}
                </ul>
              ) : null}
              <Link href="/gift-cards" className="btn btn--light">
                {home.giftCta}
              </Link>
            </div>
          </div>
          <div className={`${styles.extra} ${styles.extraGroup}`}>
            <div>
              <h3>{home.groupsTitle}</h3>
              <p>{home.groupsBody}</p>
            </div>
            <div className={styles.extraFoot}>
              <ul className={styles.chips} aria-label="Private session buyout minimums">
                {privateRates.map(({ e, cents }) => (
                  <li key={e.slug}>
                    {e.shortName} {formatMoney(cents)}
                  </li>
                ))}
              </ul>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <Link href="/book?private=1" className="btn btn--light">
                  Book private
                </Link>
                <Link href="/groups" className="btn btn--ghost">
                  Custom inquiry
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Community */}
      <section data-band="green" className={styles.community} id="community" aria-labelledby="community-title" data-cms="home.community">
        <div className={`wrap ${styles.communityGrid}`}>
          <div className={styles.communityIntro}>
            <h2 id="community-title">
              {home.communityTitle}{" "}
              {home.communityTitleAccent ? <span className="tt">{home.communityTitleAccent}</span> : null}
            </h2>
            <p>{home.communityBody}</p>
            <div className={styles.communityCtas}>
              <Link href="/events" className="btn">
                All events
              </Link>
              {business.meetupGroupUrl ? (
                <a href={business.meetupGroupUrl} className="btn btn--ghost" target="_blank" rel="noopener">
                  Join us on Meetup <span aria-hidden="true">↗</span>
                </a>
              ) : null}
            </div>
          </div>
          <div className={styles.eventList}>
            {events.length ? (
              events.map((ev) => <EventCard key={ev.id} ev={ev} compact />)
            ) : (
              <div className={styles.eventsEmpty}>
                <p>
                  <strong>{home.communityEmptyTitle}</strong>
                </p>
                <p className="muted">
                  {business.meetupGroupUrl ? home.communityEmptyBody : "Check back soon, or ask about it when you book."}
                </p>
              </div>
            )}
          </div>
        </div>
      </section>
    </MoodProvider>
  );
}
