import type { Metadata } from "next";
import Link from "next/link";
import { cardPhotoFor } from "@/components/site/media";
import { JsonLd } from "@/components/site/JsonLd";
import { priceLabel, reviewSourceLinkLabel, themeOf } from "@/components/site/format";
import { breadcrumbJsonLd } from "@/components/site/schema";
import { SiteImage } from "@/components/site/SiteImage";
import { Stars } from "@/components/site/Stars";
import { siteUrl } from "@/lib/config";
import { getActiveExperiences, getPublishedReviews, getRatingSummary } from "@/lib/queries/public";
import { publicImageForMeta, sameAsUrlsFromBusiness, socialLinksFromBusiness } from "@/lib/site-content";
import { getBusinessContent, getHostContent } from "@/lib/site-content-view";
import { Breadcrumbs } from "@/components/site/PageHeader";
import styles from "./about.module.css";
import { metaDescription, pageOpenGraph } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const host = await getHostContent();
  return {
    title: `About ${host.name}`,
    description: metaDescription(host.paragraphs[0] || `${host.name} leads Raw Planet experiences in New York City.`),
    alternates: { canonical: "/about" },
    openGraph: pageOpenGraph("/about", { type: "profile" }),
  };
}

export default async function AboutPage() {
  const [experiences, rating, reviews, host, business] = await Promise.all([
    getActiveExperiences(),
    getRatingSummary(),
    getPublishedReviews({ limit: 60 }),
    getHostContent(),
    getBusinessContent(),
  ]);
  const firstWord = host.name.split(/\s+/)[0] || "Alex";
  const hostRe = new RegExp(`${firstWord.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}|cristian|host`, "i");
  const aboutAlex = reviews.filter((r) => hostRe.test(r.body) && r.body.length < 260).slice(0, 3);
  const portrait = host.photo;
  const second = host.secondaryPhoto;

  // Group co-host summary per experience theme for the top bullets
  const coHostByTheme = new Map<string, typeof host.coHosts>();
  for (const ch of host.coHosts) {
    const list = coHostByTheme.get(ch.experienceTheme) ?? [];
    list.push(ch);
    coHostByTheme.set(ch.experienceTheme, list);
  }
  const expByTheme = new Map(experiences.map((e) => [e.theme, e]));
  const coHostedExperiences = experiences
    .map((e) => {
      const people = coHostByTheme.get(e.theme) ?? [];
      const extra = host.unlistedCoHosts[e.theme] ?? 0;
      const total = people.length + extra;
      return { exp: e, people, total };
    })
    .filter((x) => x.total > 0);
  const hasAnyCoHosts = coHostedExperiences.length > 0 || host.coHosts.length > 0;

  const sameAs = sameAsUrlsFromBusiness(business);
  const followLinks = socialLinksFromBusiness(business, { includeWebsite: true, includeMeetup: true, soundcloudFirst: true });
  const jsonLdImage = publicImageForMeta(portrait.src, siteUrl);

  return (
    <>
      <JsonLd
        data={[
          {
            "@context": "https://schema.org",
            "@type": "Person",
            name: host.fullName || host.name,
            alternateName: [host.name],
            jobTitle: host.jobTitle,
            ...(jsonLdImage ? { image: jsonLdImage } : {}),
            url: siteUrl("/about"),
            knowsLanguage: ["en", "es"],
            ...(sameAs.length ? { sameAs } : {}),
            worksFor: { "@type": "Organization", name: business.name, url: siteUrl("/") },
          },
          breadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "About", path: "/about" },
          ]),
        ]}
      />

      <section className={styles.hero} aria-labelledby="about-title" data-cms="host.profile">
        <div className={`wrap ${styles.heroGrid}`}>
          <div>
            <Breadcrumbs crumbs={[{ name: "About" }]} />
            {host.eyebrow ? <p className="eyebrow">{host.eyebrow}</p> : null}
            <h1 id="about-title" className={styles.title}>
              {host.intro}
            </h1>
            {host.paragraphs.map((p, idx) => (
              <p key={`${idx}-${p.slice(0, 20)}`} className={styles.para}>
                {p}
              </p>
            ))}
            <div className={styles.rating}>
              <strong className="tabular">{rating.score.toFixed(2)}</strong>
              <span>
                <Stars value={rating.score} size={16} />
                <br />
                from {rating.count} guest ratings
              </span>
            </div>
          </div>
          <div className={styles.photos}>
            <div className={styles.photoMain}>
              <SiteImage
                src={portrait.src}
                alt={portrait.alt}
                preload
                sizes="(max-width: 900px) 80vw, 420px"
                className={styles.cover}
                style={{ objectPosition: portrait.objectPosition || "28% 40%" }}
              />
            </div>
            {second ? (
              <div className={styles.photoSmall}>
                <SiteImage
                  src={second.src}
                  alt={second.alt}
                  sizes="(max-width: 900px) 40vw, 220px"
                  className={styles.cover}
                  style={second.objectPosition ? { objectPosition: second.objectPosition } : undefined}
                />
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {host.yearsValue || host.credits.length ? (
        <section className={styles.credits} aria-labelledby="credits-title" data-cms="host.credits">
          <div className="wrap">
            <h2 id="credits-title" className="sr-only">
              Background
            </h2>
            <dl className={styles.creditGrid}>
              {host.yearsLabel && host.yearsValue ? (
                <div>
                  <dt>{host.yearsLabel}</dt>
                  <dd>{host.yearsValue}</dd>
                </div>
              ) : null}
              {host.credits.map((c, idx) => (
                <div key={`${idx}-${c.label}`}>
                  <dt>{c.label}</dt>
                  <dd>{c.value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      ) : null}

      {hasAnyCoHosts ? (
        <section className={styles.team} aria-labelledby="team-title" data-cms="host.cohosts">
          <div className={`wrap ${styles.whyGrid}`}>
            <h2 id="team-title">Co-hosts</h2>
            <div>
              {coHostedExperiences.length ? (
                <ul className={styles.teamList}>
                  {coHostedExperiences.map(({ exp, people, total }) => (
                    <li key={exp.slug}>
                      <strong>{exp.name}</strong>
                      <span>
                        {firstWord} is joined by {total === 1 ? "one co-host" : total === 2 ? "two co-hosts" : `${total} co-hosts`}
                        {people.length ? `: ${people.map((p) => p.name).join(" and ")}` : ""}.
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
              {host.coHosts.length ? (
                <div className={styles.teamGrid}>
                  {host.coHosts.map((p) => {
                    const expLabel = p.experienceLabel || expByTheme.get(p.experienceTheme)?.shortName || p.experienceTheme;
                    return (
                      <article key={p.id} className={styles.teamCard}>
                        <div className={styles.teamHead}>
                          <div className={p.photo ? styles.teamImg : styles.teamAvatar}>
                            {p.photo ? (
                              <SiteImage
                                src={p.photo.src}
                                alt={p.photo.alt}
                                sizes="76px"
                                className={styles.cover}
                                style={p.photo.objectPosition ? { objectPosition: p.photo.objectPosition } : undefined}
                              />
                            ) : (
                              <svg viewBox="0 0 24 24" aria-hidden className={styles.teamBlank}>
                                <circle cx="12" cy="8.5" r="4" />
                                <path d="M4 21c0-4.4 3.6-7.5 8-7.5s8 3.1 8 7.5z" />
                              </svg>
                            )}
                          </div>
                          <div className={styles.teamMeta}>
                            {expLabel ? <p className={styles.teamExp}>{expLabel}</p> : null}
                            <h3>{p.name}</h3>
                            {p.role ? <p className={styles.teamRole}>{p.role}</p> : null}
                          </div>
                        </div>
                        {p.paragraphs.length ? (
                          <details className={styles.teamDetails}>
                            <summary className={styles.teamToggle}>
                              <span className={styles.toggleOpen}>Read bio</span>
                              <span className={styles.toggleClose}>Hide bio</span>
                            </summary>
                            <div className={styles.teamBio}>
                              {p.paragraphs.map((para, i) => (
                                <p key={`${i}-${para.slice(0, 28)}`}>{para}</p>
                              ))}
                            </div>
                          </details>
                        ) : null}
                      </article>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      <section className={styles.why} aria-labelledby="why-title" data-cms="host.story">
        <div className={`wrap ${styles.whyGrid}`}>
          <h2 id="why-title">{host.whyTitle}</h2>
          <div>
            {host.whyLead ? <p className="lede">{host.whyLead}</p> : null}
            {host.whyBody.map((p, idx) => (
              <p key={`${idx}-${p.slice(0, 20)}`}>{p}</p>
            ))}
          </div>
        </div>
      </section>

      <section className={styles.rooms} aria-labelledby="rooms-title">
        <div className="wrap">
          <h2 id="rooms-title" className={styles.h2}>
            The experiences
          </h2>
          <div className={styles.roomGrid}>
            {experiences.map((e) => {
              const t = themeOf(e);
              const ph = cardPhotoFor(e);
              return (
                <Link key={e.slug} href={`/experiences/${e.slug}`} className={styles.room} data-theme={t}>
                  <div className={styles.roomImg}>
                    <SiteImage src={ph.src} alt="" sizes="(max-width: 900px) 92vw, 380px" className={styles.cover} />
                  </div>
                  <strong>{e.name}</strong>
                  <span className="muted">
                    {priceLabel(e)} · {e.locationArea}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {aboutAlex.length ? (
        <section className={styles.quotes} aria-labelledby="quotes-title" data-cms="host.closing">
          <div className="wrap">
            <h2 id="quotes-title" className={styles.h2}>
              {host.reviewsHeading}
            </h2>
            <div className={styles.quoteGrid}>
              {aboutAlex.map((r) => (
                <figure key={r.id} className={styles.quote}>
                  <blockquote>
                    <p>&ldquo;{r.body}&rdquo;</p>
                  </blockquote>
                  <figcaption>
                    {r.name}
                    {r.location ? <span>, {r.location}</span> : null}
                    {r.sourceUrl ? (
                      <>
                        {" · "}
                        <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer">
                          {reviewSourceLinkLabel(r.source)}
                          <span className="sr-only"> (opens in a new tab)</span>
                        </a>
                      </>
                    ) : null}
                  </figcaption>
                </figure>
              ))}
            </div>
            <Link href="/reviews" className="btn btn--ghost">
              Read all reviews
            </Link>
          </div>
        </section>
      ) : null}

      <section className={styles.follow} aria-labelledby="follow-title" data-cms="host.closing">
        <div className={`wrap ${styles.followGrid}`}>
          <h2 id="follow-title">{host.followHeading}</h2>
          {followLinks.length ? (
            <ul className={styles.links}>
              {followLinks.map((item) => (
                <li key={`${item.label}:${item.url}`}>
                  <a href={item.url} target="_blank" rel="noopener noreferrer">
                    {item.label} <span aria-hidden="true">↗</span>
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
          <Link href="/experiences" className="btn btn--light">
            {host.bookCtaLabel}
          </Link>
        </div>
      </section>
    </>
  );
}
