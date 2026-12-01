import type { Metadata } from "next";
import Link from "next/link";
import { FaqList } from "@/components/site/FaqList";
import { resolveFaq } from "@/components/site/faq";
import { InquiryForm } from "@/components/site/InquiryForm";
import { JsonLd } from "@/components/site/JsonLd";
import { PageHeader } from "@/components/site/PageHeader";
import { ReviewCard } from "@/components/site/ReviewCard";
import { breadcrumbJsonLd } from "@/components/site/schema";
import { SiteImage } from "@/components/site/SiteImage";
import { PRIVATE_SESSION_CENTS } from "@/content/site";
import { formatMoney } from "@/lib/money";
import { themeOf } from "@/components/site/format";
import { getActiveExperiences, getPublishedReviews } from "@/lib/queries/public";
import { getFaqContent, getPagesContent } from "@/lib/site-content-view";
import styles from "./groups.module.css";
import { pageOpenGraph } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Groups & custom inquiries",
  description:
    "Book a private music production, DJ or meditation session directly online, or send a custom inquiry for corporate events, birthdays, larger groups and special setups in NYC.",
  alternates: { canonical: "/groups" },
  openGraph: pageOpenGraph("/groups"),
};

const GROUP_WORDS = /group|colleague|team|birthday|friends|party|bachelor/i;

export default async function GroupsPage({ searchParams }: PageProps<"/groups">) {
  const sp = await searchParams;
  const [experiences, reviews, pages, faqContent] = await Promise.all([
    getActiveExperiences(),
    getPublishedReviews({ limit: 60 }),
    getPagesContent(),
    getFaqContent(),
  ]);
  const copy = pages.groups;
  const requested = typeof sp.experience === "string" ? sp.experience : undefined;
  const initialExperience = experiences.some((e) => e.slug === requested) ? requested : undefined;
  const groupReviews = reviews.filter((r) => GROUP_WORDS.test(r.body)).slice(0, 3);
  const faq = resolveFaq(experiences, faqContent.entries).filter((f) => f.category === "groups");
  const img = copy.photo;

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Groups & inquiries", path: "/groups" },
        ])}
      />
      <PageHeader
        crumbs={[{ name: "Groups & custom inquiries" }]}
        eyebrow={copy.eyebrow}
        title={copy.title}
        lede={copy.lede}
        cms="pages.groups.header"
        aside={
          <div className={styles.art}>
            <div className={styles.img}>
              <SiteImage
                src={img.src}
                alt={img.alt}
                preload
                sizes="(max-width: 900px) 92vw, 460px"
                className={styles.cover}
                style={img.objectPosition ? { objectPosition: img.objectPosition } : undefined}
              />
            </div>
          </div>
        }
      >
        <div className={styles.ctas}>
          <Link href="/book?private=1" className="btn btn--accent">
            Book a private session
          </Link>
          <a href="#request" className="btn btn--ghost">
            Send a custom inquiry
          </a>
        </div>
      </PageHeader>

      <section className={styles.rates} aria-labelledby="rates-title">
        <div className="wrap">
          <h2 id="rates-title" className={styles.h2}>
            Book a private session online
          </h2>
          <ul className={styles.rateGrid}>
            {experiences.map((e) => {
              const cents = e.meta ? e.meta.privateRateCents : (PRIVATE_SESSION_CENTS[e.theme] ?? null);
              return (
                <li key={e.slug} data-theme={themeOf(e)}>
                  <h3>{e.name}</h3>
                  <p className={styles.rate}>{cents ? `From ${formatMoney(cents)}` : "Custom quote"}</p>
                  <p>
                    {cents
                      ? `Private buyout minimum for up to ${e.maxGuests} guests. Reserves the entire slot exclusively.`
                      : "Tell us about your group and we'll put a quote together."}
                  </p>
                  {cents ? (
                    <Link href={`/book/${e.slug}?private=1`} className="btn btn--sm">
                      Book private online
                      <span className="sr-only">: {e.name}</span>
                    </Link>
                  ) : (
                    <a href="#request" className="btn btn--sm">
                      Ask for a quote
                      <span className="sr-only">: {e.name}</span>
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
          <p className={styles.small} data-cms="pages.groups.rates">{copy.ratesFootnote}</p>
        </div>
      </section>

      {copy.occasions.length ? (
        <section className={styles.occasions} aria-labelledby="occ-title" data-cms="pages.groups.occasions">
          <div className="wrap">
            <h2 id="occ-title" className={styles.h2}>
              {copy.occasionsTitle}
            </h2>
            <ul className={styles.occGrid}>
              {copy.occasions.map((o, idx) => (
                <li key={`${idx}-${o.title}`} data-theme={o.theme}>
                  <h3>{o.title}</h3>
                  <p>{o.description}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      <section className={styles.request} id="request" aria-labelledby="req-title">
        <div className={`wrap ${styles.reqGrid}`}>
          <div className={styles.reqIntro} data-cms="pages.groups.steps">
            <h2 id="req-title" className={styles.h2}>
              {copy.stepsTitle}
            </h2>
            <ol className={styles.steps}>
              {copy.steps.map((s, i) => (
                <li key={`${i}-${s.title}`}>
                  <span className={styles.num} aria-hidden="true">
                    {i + 1}
                  </span>
                  <div>
                    <strong>{s.title}</strong>
                    <p>{s.description}</p>
                  </div>
                </li>
              ))}
            </ol>
            <p className={styles.small}>
              Ready to pick a time now? Both shared and private sessions can be{" "}
              <Link href="/book" className="link">
                booked directly online
              </Link>
              .
            </p>
          </div>
          <div className={styles.formCard}>
            <h3 className={styles.formTitle}>Send an inquiry</h3>
            <InquiryForm variant="group" experiences={experiences.map((e) => ({ slug: e.slug, shortName: e.shortName }))} initialExperience={initialExperience} />
          </div>
        </div>
      </section>

      {groupReviews.length ? (
        <section className={styles.reviews} aria-labelledby="gr-title">
          <div className="wrap">
            <h2 id="gr-title" className={styles.h2}>
              Groups who came before
            </h2>
            <div className={styles.reviewGrid}>
              {groupReviews.map((r) => (
                <ReviewCard key={r.id} review={r} />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {faq.length ? (
        <section className={styles.faq} aria-labelledby="gfaq-title">
          <div className={`wrap ${styles.faqGrid}`}>
            <h2 id="gfaq-title">Questions</h2>
            <FaqList items={faq} />
          </div>
        </section>
      ) : null}
    </>
  );
}
