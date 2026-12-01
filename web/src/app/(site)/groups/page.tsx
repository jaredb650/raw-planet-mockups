import type { Metadata } from "next";
import Link from "next/link";
import { FaqList } from "@/components/site/FaqList";
import { resolveFaq } from "@/components/site/faq";
import { InquiryForm } from "@/components/site/InquiryForm";
import { JsonLd } from "@/components/site/JsonLd";
import { sectionLabel } from "@/components/site/a11y";
import { PageHeader } from "@/components/site/PageHeader";
import { ReviewCard } from "@/components/site/ReviewCard";
import { breadcrumbJsonLd } from "@/components/site/schema";
import { SiteImage } from "@/components/site/SiteImage";
import { getActiveExperiences, getPublishedReviews } from "@/lib/queries/public";
import { getFaqContent, getPagesContent } from "@/lib/site-content-view";
import styles from "./groups.module.css";
import { pageOpenGraph } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Groups & custom inquiries",
  description:
    "Planning a corporate event, a very large group or something custom in NYC? Send an inquiry for music production, DJ and sound meditation experiences built around your group.",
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
          <a href="#request" className="btn btn--accent">
            Send an inquiry
          </a>
        </div>
      </PageHeader>

      {copy.occasions.length ? (
        <section className={styles.occasions} {...sectionLabel("occ-title", Boolean(copy.occasionsTitle), "Occasions")} data-cms="pages.groups.occasions">
          <div className="wrap">
            {copy.occasionsTitle ? (
              <h2 id="occ-title" className={styles.h2}>
                {copy.occasionsTitle}
              </h2>
            ) : null}
            <ul className={styles.occGrid}>
              {copy.occasions.map((o, idx) => (
                <li key={`${idx}-${o.title}`} data-theme={o.theme}>
                  <h3>{o.title}</h3>
                  {o.description ? <p>{o.description}</p> : null}
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      <section className={styles.request} id="request" {...sectionLabel("req-title", Boolean(copy.stepsTitle), "Send an inquiry")}>
        <div className={`wrap ${styles.reqGrid}`}>
          <div className={styles.reqIntro} data-cms="pages.groups.steps">
            {copy.stepsTitle ? (
              <h2 id="req-title" className={styles.h2}>
                {copy.stepsTitle}
              </h2>
            ) : null}
            <ol className={styles.steps}>
              {copy.steps.map((s, i) => (
                <li key={`${i}-${s.title}`}>
                  <span className={styles.num} aria-hidden="true">
                    {i + 1}
                  </span>
                  <div>
                    <strong>{s.title}</strong>
                    {s.description ? <p>{s.description}</p> : null}
                  </div>
                </li>
              ))}
            </ol>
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

      {/* This page is for custom requests only. Private sessions are booked on the calendar, so point strays there. */}
      <section className={styles.private} aria-labelledby="private-title">
        <div className={`wrap ${styles.privateGrid}`}>
          <div>
            <h2 id="private-title">Looking to book a private session instead?</h2>
            <p>You don&rsquo;t need to send an inquiry. Check the calendar, pick a day and choose &ldquo;Private&rdquo; to see private pricing and reserve the whole studio for your group.</p>
          </div>
          <Link href="/book?private=1" className="btn btn--light">
            Check the calendar
          </Link>
        </div>
      </section>
    </>
  );
}
