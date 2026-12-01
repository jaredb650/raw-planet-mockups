import type { Metadata } from "next";
import Link from "next/link";
import { sectionLabel } from "@/components/site/a11y";
import { ExperienceRows } from "@/components/site/ExperienceRow";
import { ageLabel, durationLabel, extraHourCents, groupLabel, priceLabel, themeOf } from "@/components/site/format";
import { JsonLd } from "@/components/site/JsonLd";
import { PageHeader } from "@/components/site/PageHeader";
import { breadcrumbJsonLd } from "@/components/site/schema";
import { siteUrl } from "@/lib/config";
import { isInquiryOnly } from "@/lib/experience-meta";
import { formatMoney } from "@/lib/money";
import { getActiveExperiences } from "@/lib/queries/public";
import { getPagesContent } from "@/lib/site-content-view";
import styles from "./experiences.module.css";
import { pageOpenGraph } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Experiences",
  description: "Music production, DJ and meditation experiences in New York City. Two hours, beginner-friendly and hosted by producer Alex Gentil.",
  alternates: { canonical: "/experiences" },
  openGraph: pageOpenGraph("/experiences"),
};

const TAKE_HOME: Record<string, string> = {
  production: "A bounced audio file of your music",
  dj: "A recording of the mix you create",
  wellness: "The full meditation recording and original compositions",
};

export default async function ExperiencesPage() {
  const [experiences, pages] = await Promise.all([getActiveExperiences(), getPagesContent()]);
  const copy = pages.experiences;
  return (
    <>
      <JsonLd
        data={[
          breadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "Experiences", path: "/experiences" },
          ]),
          {
            "@context": "https://schema.org",
            "@type": "ItemList",
            itemListElement: experiences.map((e, i) => ({ "@type": "ListItem", position: i + 1, url: siteUrl(`/experiences/${e.slug}`), name: e.name })),
          },
        ]}
      />
      <PageHeader
        crumbs={[{ name: "Experiences" }]}
        eyebrow={copy.eyebrow}
        title={copy.title}
        lede={copy.lede}
        cms="pages.experiences.header"
      />

      <section className={styles.compareWrap} aria-labelledby="compare-title">
        <div className="wrap">
          <h2 id="compare-title" className="sr-only">
            Compare the experiences
          </h2>
          <div className={styles.compare} role="region" aria-label="Compare experiences" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th scope="col">
                    <span className="sr-only">Detail</span>
                  </th>
                  {experiences.map((e) => (
                    <th key={e.slug} scope="col" data-theme={themeOf(e)}>
                      <Link href={`/experiences/${e.slug}`}>{e.shortName}</Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">Length</th>
                  {experiences.map((e) => (
                    <td key={e.slug}>{durationLabel(e)}</td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">Price</th>
                  {experiences.map((e) => (
                    <td key={e.slug}>
                      {priceLabel(e)} {e.isPlaceholder ? <span className="tag-ph">to confirm</span> : null}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">Private buyout</th>
                  {experiences.map((e) => {
                    const rate = e.meta?.privateRateCents;
                    return <td key={e.slug}>{rate ? `From ${formatMoney(rate)}` : "Custom quote"}</td>;
                  })}
                </tr>
                <tr>
                  <th scope="row">Extra hours</th>
                  {experiences.map((e) => {
                    const extra = extraHourCents(e);
                    return <td key={e.slug}>{extra ? `${formatMoney(extra)} per hour` : "Not offered"}</td>;
                  })}
                </tr>
                <tr>
                  <th scope="row">Who</th>
                  {experiences.map((e) => (
                    <td key={e.slug}>
                      {groupLabel(e)}
                      {ageLabel(e) ? `, ${ageLabel(e)!.toLowerCase()}` : ""}
                    </td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">Where</th>
                  {experiences.map((e) => (
                    <td key={e.slug}>{e.locationArea}</td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">You leave with</th>
                  {experiences.map((e) => (
                    <td key={e.slug}>{e.meta?.takeHome || TAKE_HOME[themeOf(e)] || "Memories from the studio"}</td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">
                    <span className="sr-only">Book</span>
                  </th>
                  {experiences.map((e) => (
                    <td key={e.slug} data-theme={themeOf(e)}>
                      <Link href={`/experiences/${e.slug}#book`} className="btn btn--accent btn--sm">
                        {isInquiryOnly(e) ? "Ask about dates" : "Check dates"}
                        <span className="sr-only"> for {e.shortName}</span>
                      </Link>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className={styles.rows} aria-label="The experiences">
        <div className="wrap">
          <ExperienceRows experiences={experiences} />
        </div>
      </section>

      <section className={styles.cta} {...sectionLabel("cta-title", Boolean(copy.ctaTitle), "Not sure which one?")} data-cms="pages.experiences.cta">
        <div className={`wrap ${styles.ctaGrid}`}>
          {copy.ctaTitle ? <h2 id="cta-title">{copy.ctaTitle}</h2> : null}
          {copy.ctaBody ? <p>{copy.ctaBody}</p> : null}
          <div className={styles.ctaBtns}>
            {copy.ctaButton ? (
              <Link href="/contact" className="btn btn--light">
                {copy.ctaButton}
              </Link>
            ) : null}
            <Link href="/groups" className="btn btn--ghost">
              Groups &amp; inquiries
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
