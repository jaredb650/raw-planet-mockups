import type { Metadata } from "next";
import Link from "next/link";
import { themeOf } from "@/components/site/format";
import { JsonLd } from "@/components/site/JsonLd";
import { meditationReel, productionReel } from "@/components/site/media";
import { sectionLabel } from "@/components/site/a11y";
import { PageHeader } from "@/components/site/PageHeader";
import { GuestVideo } from "@/components/site/GuestVideo";
import { ReelPlayer } from "@/components/site/ReelPlayer";
import { ReviewCard } from "@/components/site/ReviewCard";
import { breadcrumbJsonLd, businessJsonLd, reviewJsonLd } from "@/components/site/schema";
import { Stars } from "@/components/site/Stars";
import { getActiveExperiences, getPublishedReviews, getRatingSummary } from "@/lib/queries/public";
import { getBusinessContent, getHomeContent, getHostContent, getPagesContent } from "@/lib/site-content-view";
import { videoEmbed } from "@/lib/video";
import styles from "./reviews.module.css";
import { pageOpenGraph } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const [business, pages] = await Promise.all([getBusinessContent(), getPagesContent()]);
  return {
    title: pages.reviews.title || "Reviews",
    description: `Rated ${business.airbnbScore} out of 5 by guests. ${pages.reviews.lede}`.slice(0, 300),
    alternates: { canonical: "/reviews" },
    openGraph: pageOpenGraph("/reviews"),
  };
}

const VIDEOS = [
  meditationReel && {
    video: meditationReel,
    theme: "wellness",
    title: "Inside the Meditation Experience",
    note: "Sound on. A real group session: crystal bowls, live soundscapes and projected visuals.",
  },
  productionReel && {
    video: productionReel,
    theme: "production",
    title: "A music production session",
    note: "Studio b-roll, Alex at the desk and real guest reviews on screen.",
  },
].filter(Boolean) as { video: NonNullable<typeof meditationReel>; theme: string; title: string; note: string }[];

export default async function ReviewsPage({ searchParams }: PageProps<"/reviews">) {
  const [sp, experiences, rating, all, pages, business, host, home] = await Promise.all([
    searchParams,
    getActiveExperiences(),
    getRatingSummary(),
    getPublishedReviews({ limit: 200 }),
    getPagesContent(),
    getBusinessContent(),
    getHostContent(),
    getHomeContent(),
  ]);
  const rv = pages.reviews;
  const filter = typeof sp.experience === "string" && experiences.some((e) => e.slug === sp.experience) ? sp.experience : null;
  const list = filter ? all.filter((r) => r.experienceSlug === filter) : all;
  const nameBySlug = Object.fromEntries(experiences.map((e) => [e.slug, e.shortName]));
  const counts = Object.fromEntries(experiences.map((e) => [e.slug, all.filter((r) => r.experienceSlug === e.slug).length]));
  const dist = [5, 4, 3, 2, 1].map((s) => ({ s, n: all.filter((r) => r.rating === s).length }));
  const maxN = Math.max(1, ...dist.map((d) => d.n));
  const guestVideos = all.filter((r) => videoEmbed(r.videoUrl));

  return (
    <>
      <JsonLd
        data={[
          { ...businessJsonLd(rating, home.heroMainPhoto.src, business, host.name), review: all.slice(0, 20).map(reviewJsonLd) },
          breadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: rv.title || "Reviews", path: "/reviews" },
          ]),
        ]}
      />
      <PageHeader
        crumbs={[{ name: rv.title || "Reviews" }]}
        title={rv.title}
        tone="accent"
        lede={rv.lede}
        cms="pages.reviews.header"
        aside={
          <div className={styles.summary} data-cms="business.rating">
            <div className={styles.score}>
              <strong className="tabular">{rating.score.toFixed(2)}</strong>
              <span>
                <Stars value={rating.score} size={20} label={`${rating.score.toFixed(2)} out of 5`} />
                <br />
                from {rating.count} ratings
              </span>
            </div>
            <ul className={styles.dist} aria-label="Rating breakdown of the reviews on this page">
              {dist.map((d) => (
                <li key={d.s}>
                  <span>{d.s}★</span>
                  <span className={styles.bar} aria-hidden="true">
                    <span style={{ width: `${(d.n / maxN) * 100}%` }} />
                  </span>
                  <span className="tabular">{d.n}</span>
                </li>
              ))}
            </ul>
            {business.airbnbCount > 0 ? (
              <p className={styles.source}>
                Includes {business.airbnbCount} ratings from our Airbnb Experiences listing plus reviews from guests who booked here.
              </p>
            ) : null}
          </div>
        }
      />

      {VIDEOS.length || guestVideos.length ? (
        <section className={styles.videos} aria-labelledby="videos-title">
          <div className="wrap">
            <h2 id="videos-title" className={styles.h2}>
              Watch, then decide
            </h2>
            <div className={styles.videoGrid}>
              {guestVideos.map((r) => (
                <figure key={r.id} className={styles.videoCard} data-theme={themeOf(experiences.find((e) => e.slug === r.experienceSlug) ?? { theme: "wellness" })}>
                  <GuestVideo url={r.videoUrl!} title={`${r.name}'s video review`} />
                  <figcaption>
                    <strong>
                      {r.name}
                      {r.experienceSlug && nameBySlug[r.experienceSlug] ? ` · ${nameBySlug[r.experienceSlug]}` : ""}
                    </strong>
                    <span>&ldquo;{r.body.length > 140 ? `${r.body.slice(0, 137).trimEnd()}…` : r.body}&rdquo;</span>
                  </figcaption>
                </figure>
              ))}
              {VIDEOS.map((v) => (
                <figure key={v.video.src} className={styles.videoCard} data-theme={v.theme}>
                  <ReelPlayer video={v.video} title={v.title} />
                  <figcaption>
                    <strong>{v.title}</strong>
                    <span>{v.note}</span>
                  </figcaption>
                </figure>
              ))}
              <div className={styles.videoAsk} data-cms="pages.reviews.video">
                {rv.videoAskTitle ? <h3>{rv.videoAskTitle}</h3> : null}
                {rv.videoAskBody ? <p>{rv.videoAskBody}</p> : null}
                <Link href="/contact" className="btn btn--ghost btn--sm">
                  Share your story
                </Link>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      <section className={styles.listSection} id="all" aria-labelledby="list-title">
        <div className="wrap">
          <div className={styles.listHead}>
            <h2 id="list-title" className={styles.h2}>
              {filter ? `${nameBySlug[filter]} reviews` : "All reviews"}
            </h2>
            <nav aria-label="Filter reviews by experience">
              <ul className={styles.filters}>
                <li>
                  <Link href="/reviews#all" aria-current={!filter ? "page" : undefined}>
                    All <span>{all.length}</span>
                  </Link>
                </li>
                {experiences
                  .filter((e) => counts[e.slug])
                  .map((e) => (
                    <li key={e.slug} data-theme={themeOf(e)}>
                      <Link href={`/reviews?experience=${e.slug}#all`} aria-current={filter === e.slug ? "page" : undefined}>
                        {e.shortName} <span>{counts[e.slug]}</span>
                      </Link>
                    </li>
                  ))}
              </ul>
            </nav>
          </div>
          {list.length ? (
            <div className={styles.grid}>
              {list.map((r) => (
                <ReviewCard key={r.id} review={r} experienceName={r.experienceSlug ? nameBySlug[r.experienceSlug] : undefined} />
              ))}
            </div>
          ) : (
            <p className={styles.empty}>
              No reviews for this experience yet. <Link href="/reviews#all" className="link">See all reviews</Link>.
            </p>
          )}
        </div>
      </section>

      <section className={styles.cta} {...sectionLabel("cta-title", Boolean(rv.ctaTitle), "Book an experience")} data-cms="pages.reviews.cta">
        <div className={`wrap ${styles.ctaGrid}`}>
          {rv.ctaTitle ? <h2 id="cta-title">{rv.ctaTitle}</h2> : null}
          {rv.ctaBody ? <p>{rv.ctaBody}</p> : null}
          <Link href="/experiences" className="btn btn--light">
            Find your session
          </Link>
        </div>
      </section>
    </>
  );
}
