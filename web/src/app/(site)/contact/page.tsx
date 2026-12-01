import type { Metadata } from "next";
import Link from "next/link";
import { InquiryForm } from "@/components/site/InquiryForm";
import { JsonLd } from "@/components/site/JsonLd";
import { PageHeader } from "@/components/site/PageHeader";
import { breadcrumbJsonLd } from "@/components/site/schema";
import { getActiveExperiences } from "@/lib/queries/public";
import { socialLinksFromBusiness } from "@/lib/site-content";
import { getBusinessContent, getPagesContent } from "@/lib/site-content-view";
import styles from "./contact.module.css";
import { pageOpenGraph } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Contact",
  description: "Questions about a session, a group or a gift? Write to Alex at Raw Planet Experiences. English or Spanish.",
  alternates: { canonical: "/contact" },
  openGraph: pageOpenGraph("/contact"),
};

export default async function ContactPage() {
  const [experiences, pages, business] = await Promise.all([
    getActiveExperiences(),
    getPagesContent(),
    getBusinessContent(),
  ]);
  const copy = pages.contact;
  const socialLinks = socialLinksFromBusiness(business, { includeMeetup: true, includeWebsite: true });

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Contact", path: "/contact" },
        ])}
      />
      <PageHeader crumbs={[{ name: "Contact" }]} title={copy.title} lede={copy.lede} cms="pages.contact.header" />
      <section className={styles.section} aria-label="Contact options">
        <div className={`wrap ${styles.grid}`}>
          <div className={styles.formCard}>
            <h2 className={styles.h2}>Send a message</h2>
            <InquiryForm variant="contact" experiences={experiences.map((e) => ({ slug: e.slug, shortName: e.shortName }))} />
          </div>
          <aside className={styles.side} aria-label="Other ways to reach us" data-cms="pages.contact.side">
            <div className={styles.tile} data-cms="business.contact">
              <h2 className={styles.h3}>Email</h2>
              <p>
                <a href={`mailto:${business.contactEmail}`} className="link">
                  {business.contactEmail}
                </a>
              </p>
            </div>
            <div className={styles.tile}>
              <h2 className={styles.h3}>Already booked?</h2>
              {copy.alreadyBookedBody ? <p>{copy.alreadyBookedBody}</p> : null}
              <Link href="/manage" className="btn btn--ghost btn--sm">
                Manage a booking
              </Link>
            </div>
            <div className={styles.tile}>
              <h2 className={styles.h3}>Planning for a group?</h2>
              {copy.groupsBody ? <p>{copy.groupsBody}</p> : null}
              <Link href="/groups#request" className="btn btn--ghost btn--sm">
                Custom inquiry
              </Link>
            </div>
            {socialLinks.length ? (
              <div className={styles.tile} data-cms="business.social">
                <h2 className={styles.h3}>Follow along</h2>
                <ul className={styles.social}>
                  {socialLinks.map((item) => (
                    <li key={`${item.label}:${item.url}`}>
                      <a href={item.url} className="link" target="_blank" rel="noopener noreferrer">
                        {item.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <p className={styles.note}>
              {copy.studioNote ? <>{copy.studioNote} </> : null}
              <Link href="/faq" className="link">
                Read the FAQ
              </Link>
            </p>
          </aside>
        </div>
      </section>
    </>
  );
}
