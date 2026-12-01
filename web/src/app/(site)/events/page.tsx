import type { Metadata } from "next";
import Link from "next/link";
import { EventCard } from "@/components/site/EventCard";
import { JsonLd } from "@/components/site/JsonLd";
import { sectionLabel } from "@/components/site/a11y";
import { PageHeader } from "@/components/site/PageHeader";
import { breadcrumbJsonLd, eventJsonLd } from "@/components/site/schema";
import { SiteImage } from "@/components/site/SiteImage";
import { getUpcomingEvents } from "@/lib/queries/public";
import { getBusinessContent, getPagesContent } from "@/lib/site-content-view";
import styles from "./events.module.css";
import { pageOpenGraph } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Community events & meetups",
  description:
    "Free meetups every three weeks for electronic music producers, DJs and musicians in New York City: production talk, live demos and track feedback at Mercy Sound Studios.",
  alternates: { canonical: "/events" },
  openGraph: pageOpenGraph("/events"),
};

export default async function EventsPage() {
  const [events, pages, business] = await Promise.all([
    getUpcomingEvents(24),
    getPagesContent(),
    getBusinessContent(),
  ]);
  const copy = pages.events;
  const meetup = business.meetupGroupUrl;
  const img = copy.photo;

  return (
    <>
      <JsonLd
        data={[
          breadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "Events", path: "/events" },
          ]),
          ...events.slice(0, 10).map((ev) => eventJsonLd(ev, ev.imageUrl ?? img.src)),
        ]}
      />
      <PageHeader
        crumbs={[{ name: "Events" }]}
        eyebrow={copy.eyebrow}
        title={copy.title}
        lede={copy.lede}
        cms="pages.events.header"
        aside={
          <div className={styles.headArt}>
            <div className={styles.headImg}>
              <SiteImage
                src={img.src}
                alt={img.alt}
                preload
                sizes="(max-width: 900px) 92vw, 440px"
                className={styles.cover}
                style={img.objectPosition ? { objectPosition: img.objectPosition } : undefined}
              />
            </div>
          </div>
        }
      >
        <div className={styles.headCtas}>
          <a href="#upcoming" className="btn btn--accent">
            See upcoming dates
          </a>
          {meetup ? (
            <a href={meetup} className="btn btn--ghost" target="_blank" rel="noopener">
              Follow on Meetup <span aria-hidden="true">↗</span>
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          ) : null}
        </div>
      </PageHeader>

      <section className={styles.upcoming} id="upcoming" aria-labelledby="upcoming-title">
        <div className="wrap">
          <div className={styles.listHead}>
            <h2 id="upcoming-title">Upcoming</h2>
            <p className="muted">RSVP here or on Meetup; either one saves your spot. Times are New York time.</p>
          </div>
          {events.length ? (
            <div className={styles.list}>
              {events.map((ev) => (
                <EventCard key={ev.id} ev={ev} />
              ))}
            </div>
          ) : (
            <div className={styles.empty}>
              <p className={styles.emptyTitle}>The next meetup is being scheduled.</p>
              <p className="muted">
                {meetup ? (
                  <>
                    <a href={meetup} className="link" target="_blank" rel="noopener">
                      Follow the group on Meetup
                    </a>{" "}
                    to hear first, or{" "}
                  </>
                ) : null}
                <Link href="/contact" className="link">
                  drop us a line
                </Link>{" "}
                and we&rsquo;ll let you know.
              </p>
            </div>
          )}
        </div>
      </section>

      {copy.whatHappens.length ? (
        <section className={styles.how} {...sectionLabel("how-title", Boolean(copy.whatHappensTitle), "What happens at a meetup")} data-cms="pages.events.what">
          <div className="wrap">
            {copy.whatHappensTitle ? (
              <h2 id="how-title" className={styles.howTitle}>
                {copy.whatHappensTitle}
              </h2>
            ) : null}
            <ul className={styles.howList}>
              {copy.whatHappens.map((w, idx) => (
                <li key={`${idx}-${w.title}`}>
                  <h3>{w.title}</h3>
                  {w.description ? <p>{w.description}</p> : null}
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      <section className={styles.next} {...sectionLabel("next-title", Boolean(copy.ctaTitle), "More from Raw Planet")} data-cms="pages.events.cta">
        <div className={`wrap ${styles.nextGrid}`}>
          <div>
            {copy.ctaTitle ? <h2 id="next-title">{copy.ctaTitle}</h2> : null}
            {copy.ctaBody ? <p>{copy.ctaBody}</p> : null}
          </div>
          <div className={styles.nextBtns}>
            <Link href="/experiences" className="btn btn--light">
              See the experiences
            </Link>
            <Link href="/groups" className="btn btn--ghost">
              Host your own event
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
