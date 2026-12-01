import type { Metadata } from "next";
import Link from "next/link";
import { cardPhotoFor } from "@/components/site/media";
import { sectionLabel } from "@/components/site/a11y";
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

  const expsByTheme = new Map<string, typeof experiences>();
  for (const e of experiences) expsByTheme.set(e.theme, [...(expsByTheme.get(e.theme) ?? []), e]);
  const countWord = (n: number) => ["no", "one", "two", "three", "four", "five"][n] ?? String(n);
  // Co-hosts without a profile yet still get a mention, per experience.
  const unlistedNotes = Object.entries(host.unlistedCoHosts)
    .filter(([theme, n]) => n > 0 && expsByTheme.has(theme))
    .map(([theme, n]) => {
      const names = expsByTheme.get(theme)!.map((e) => e.name).join(" and ");
      const more = host.coHosts.length ? " more" : "";
      return `${firstWord} also works with ${countWord(n)}${more} co-host${n === 1 ? "" : "s"} on ${names}.`;
    });
  const hasAnyCoHosts = host.coHosts.length > 0 || unlistedNotes.length > 0;
  const hasCredits = Boolean((host.yearsLabel && host.yearsValue) || host.credits.length);
  // Headings, the story and the closing button may be left empty in Admin → Website & legal; empty pieces are left off.
  const hasStory = Boolean(host.whyTitle || host.whyLead || host.whyBody.length);

  const sameAs = sameAsUrlsFromBusiness(business);
  const followLinks = socialLinksFromBusiness(business, { includeWebsite: true, includeMeetup: true, soundcloudFirst: true });
  const jsonLdImage = publicImageForMeta(portrait.src, siteUrl);
  const hasClosing = Boolean(host.followHeading || followLinks.length || host.bookCtaLabel);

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

      <section data-band="purple" className={styles.hero} aria-labelledby="about-title" data-cms="host.profile">
        <div className={`wrap ${styles.heroGrid}`}>
          <div>
            <Breadcrumbs crumbs={[{ name: "About" }]} />
            {host.eyebrow ? <p className="eyebrow">{host.eyebrow}</p> : null}
            <h1 id="about-title" className={host.intro ? styles.title : "sr-only"}>
              {host.intro || `About ${host.name}`}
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
        {hasCredits ? (
          <div className="wrap" data-cms="host.credits">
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
        ) : null}
      </section>

      {hasAnyCoHosts ? (
        <section data-band="sand" className={styles.team} id="co-hosts" aria-labelledby="team-title" data-cms="host.cohosts">
          <div className="wrap">
            <div className={styles.teamHead}>
              <div>
                <p className="eyebrow">Also in the studio</p>
                <h2 id="team-title">Co-hosts</h2>
              </div>
              {host.coHostsIntro ? <p className="lede">{host.coHostsIntro}</p> : null}
            </div>
            {host.coHosts.length ? (
              <div className={styles.teamList}>
                {host.coHosts.map((p) => {
                  const exps = p.experienceLabel ? [] : (expsByTheme.get(p.experienceTheme) ?? []);
                  const label = p.experienceLabel || (exps.length ? "" : p.experienceTheme);
                  const [lead, ...rest] = p.paragraphs;
                  return (
                    <article key={p.id} className={styles.person}>
                      <div className={styles.personImg}>
                        {p.photo ? (
                          <SiteImage
                            src={p.photo.src}
                            alt={p.photo.alt}
                            sizes="(max-width: 700px) 92vw, 300px"
                            className={styles.cover}
                            style={p.photo.objectPosition ? { objectPosition: p.photo.objectPosition } : undefined}
                          />
                        ) : (
                          <svg viewBox="0 0 24 24" aria-hidden className={styles.personBlank}>
                            <circle cx="12" cy="8.5" r="4" />
                            <path d="M4 21c0-4.4 3.6-7.5 8-7.5s8 3.1 8 7.5z" />
                          </svg>
                        )}
                      </div>
                      <div className={styles.personBody}>
                        <h3>{p.name}</h3>
                        {p.role ? <p className={styles.personRole}>{p.role}</p> : null}
                        {exps.length || label ? (
                          <p className={styles.personExps}>
                            <span>Co-hosts</span>
                            {label ? <b>{label}</b> : null}
                            {exps.map((e) => (
                              <Link key={e.slug} href={`/experiences/${e.slug}`}>
                                {e.shortName || e.name}
                              </Link>
                            ))}
                          </p>
                        ) : null}
                        {lead ? <p className={styles.personLead}>{lead}</p> : null}
                        {rest.length ? (
                          <details className={styles.personDetails}>
                            <summary className={styles.personToggle}>
                              <span className={styles.toggleOpen}>Read full bio</span>
                              <span className={styles.toggleClose}>Show less</span>
                              <span className="sr-only"> for {p.name}</span>
                            </summary>
                            <div className={styles.personMore}>
                              {rest.map((para, i) => (
                                <p key={`${i}-${para.slice(0, 28)}`}>{para}</p>
                              ))}
                            </div>
                          </details>
                        ) : null}
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : null}
            {unlistedNotes.length ? <p className={styles.teamNote}>{unlistedNotes.join(" ")}</p> : null}
          </div>
        </section>
      ) : null}

      {hasStory ? (
        <section data-band="orange" className={styles.why} {...sectionLabel("why-title", Boolean(host.whyTitle), "The studio story")} data-cms="host.story">
          <div className={`wrap ${styles.whyGrid}`} style={host.whyTitle ? undefined : { gridTemplateColumns: "1fr" }}>
            {host.whyTitle ? <h2 id="why-title">{host.whyTitle}</h2> : null}
            <div>
              {host.whyLead ? <p className="lede">{host.whyLead}</p> : null}
              {host.whyBody.map((p, idx) => (
                <p key={`${idx}-${p.slice(0, 20)}`}>{p}</p>
              ))}
            </div>
          </div>
        </section>
      ) : null}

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
        <section data-band="sand" className={styles.quotes} {...sectionLabel("quotes-title", Boolean(host.reviewsHeading), "What guests say")} data-cms="host.closing">
          <div className="wrap">
            {host.reviewsHeading ? (
              <h2 id="quotes-title" className={styles.h2}>
                {host.reviewsHeading}
              </h2>
            ) : null}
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

      {hasClosing ? (
        <section data-band="green" className={styles.follow} {...sectionLabel("follow-title", Boolean(host.followHeading), "Listen and follow")} data-cms="host.closing">
          <div className={`wrap ${styles.followGrid}`}>
            {host.followHeading ? <h2 id="follow-title">{host.followHeading}</h2> : null}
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
            {host.bookCtaLabel ? (
              <Link href="/experiences" className="btn btn--accent">
                {host.bookCtaLabel}
              </Link>
            ) : null}
          </div>
        </section>
      ) : null}
    </>
  );
}
