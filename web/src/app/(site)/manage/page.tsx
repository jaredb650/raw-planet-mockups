import type { Metadata } from "next";
import Link from "next/link";
import { ManageFinder } from "@/components/booking/ManageFinder";
import { noticeLabel } from "@/components/booking/format";
import { getActiveExperiences } from "@/lib/queries/public";
import { rescheduleLimitWords } from "@/lib/booking/service";
import { getBusinessContent, getPagesContent } from "@/lib/site-content-view";
import styles from "@/components/booking/pages.module.css";
import { requestManageLinks } from "./actions";
import { pageOpenGraph } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Manage your booking",
  description: "Change the time of your session, cancel, or get your confirmation again.",
  alternates: { canonical: "/manage" },
  openGraph: pageOpenGraph("/manage"),
};

export default async function ManagePage() {
  const [experiences, pages, business] = await Promise.all([getActiveExperiences(), getPagesContent(), getBusinessContent()]);
  const mg = pages.manage;
  return (
    <section className={styles.page}>
      <div className="wrap">
        <header className={styles.head} data-cms="pages.manage.header">
          {/* Left empty in the editor = left off the page; the page still keeps one main heading for screen readers. */}
          <div>
            {mg.eyebrow ? <p className="eyebrow">{mg.eyebrow}</p> : null}
            <h1 className={mg.title ? styles.title : "sr-only"}>{mg.title || "Manage your booking"}</h1>
          </div>
          {mg.lede ? <p className="lede">{mg.lede}</p> : null}
        </header>
        <div className={styles.layout}>
          <div className={styles.card}>
            <h2 className={styles.cardTitle}>Get your booking link</h2>
            <p className="muted">
              Every confirmation email has a &ldquo;Manage booking&rdquo; button. Can&rsquo;t find it? Enter your email and we&rsquo;ll
              send it again.
            </p>
            <ManageFinder action={requestManageLinks} />
          </div>
          <aside className={styles.aside}>
            <div className={styles.cardSoft}>
              <h2 className={styles.cardTitle}>Good to know</h2>
              <ul className={styles.trust}>
                {experiences.map((e) => (
                  <li key={e.slug}>
                    {e.shortName}: free cancellation up to {noticeLabel(e.cancellationHours)} before.
                  </li>
                ))}
                <li>You can move your session yourself, {rescheduleLimitWords()} per booking, to a time at the same price or lower.</li>
                <li>Refunds go back to your card in 5 to 10 days.</li>
                <li>Booked through Airbnb? Manage it in the Airbnb app.</li>
              </ul>
              <p className="small" style={{ margin: "16px 0 0" }}>
                Something else?{" "}
                <a className="link" href={`mailto:${business.contactEmail}`}>
                  {business.contactEmail}
                </a>{" "}
                or <Link className="link" href="/contact">send us a message</Link>.
              </p>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
