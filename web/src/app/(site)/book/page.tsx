import type { Metadata } from "next";
import { BookingPicker } from "@/components/booking/BookingPicker";
import { getActiveExperiences } from "@/lib/queries/public";
import { getPagesContent } from "@/lib/site-content-view";
import styles from "@/components/booking/pages.module.css";
import { pageOpenGraph } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Book a session",
  description: "Pick an experience, a day and a start time. See live availability and book in a minute. Free cancellation.",
  alternates: { canonical: "/book" },
  openGraph: pageOpenGraph("/book"),
};

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function BookPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [sp, experiences, pages] = await Promise.all([searchParams, getActiveExperiences(), getPagesContent()]);
  const bk = pages.book;
  const slug = one(sp.experience);
  const initialSlug = experiences.some((e) => e.slug === slug) ? slug : undefined;
  const guests = Number(one(sp.guests));
  const duration = Number(one(sp.duration));
  const privateParam = one(sp.private);
  const initialPrivate = privateParam === "1" || privateParam === "true";

  return (
    <section className={styles.page}>
      <div className="wrap">
        <header className={styles.head} data-cms="pages.book.header">
          {/* Left empty in the editor = left off the page; the page still keeps one main heading for screen readers. */}
          <div>
            {bk.eyebrow ? <p className="eyebrow">{bk.eyebrow}</p> : null}
            <h1 className={bk.title ? styles.title : "sr-only"}>{bk.title || "Book a session"}</h1>
          </div>
          {bk.lede ? <p className="lede">{bk.lede}</p> : null}
        </header>
        <BookingPicker
          experiences={experiences}
          initialSlug={initialSlug}
          initialDate={one(sp.date)}
          initialDuration={Number.isFinite(duration) ? duration : undefined}
          initialGuests={Number.isFinite(guests) && guests > 0 ? guests : undefined}
          initialPrivate={initialPrivate}
        />
      </div>
    </section>
  );
}
