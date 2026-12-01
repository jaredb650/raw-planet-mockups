import Link from "next/link";
import { defaultBusinessContent, socialLinksFromBusiness, type BusinessContent } from "@/lib/site-content";
import styles from "./SiteFooter.module.css";

export function SiteFooter({
  experiences,
  business,
}: {
  experiences: { slug: string; shortName: string }[];
  business?: BusinessContent;
}) {
  const biz = business ?? defaultBusinessContent();
  const socialLinks = socialLinksFromBusiness(biz, { includeMeetup: true, includeWebsite: false });
  const year = new Date().getFullYear();
  return (
    <footer className={styles.foot}>
      <div className="wrap">
        <div className={styles.bigRow}>
          <p className={styles.big}>
            <Link href="/book">
              Book an experience
            </Link>
          </p>
          {/* Both lines may be left empty; the paragraph stays so the editor's preview can still point at this spot. */}
          <p className={styles.bigSide} data-cms="business.footer">
            {biz.footerTagline}
            {biz.footerLangNote ? <span className={styles.lang}>{biz.footerLangNote}</span> : null}
          </p>
        </div>
        <div className={styles.cols}>
          <div>
            <h2 className={styles.h}>Experiences</h2>
            {experiences.map((e) => (
              <Link key={e.slug} href={`/experiences/${e.slug}`}>
                {e.shortName}
              </Link>
            ))}
            <Link href="/groups">Groups &amp; custom inquiries</Link>
          </div>
          <div>
            <h2 className={styles.h}>Plan</h2>
            <Link href="/book">Book a session</Link>
            <Link href="/gift-cards">Gift cards</Link>
            <Link href="/manage">Manage a booking</Link>
            <Link href="/events">Community events</Link>
          </div>
          <div>
            <h2 className={styles.h}>{biz.shortName}</h2>
            <Link href="/about">About</Link>
            <Link href="/reviews">Reviews</Link>
            <Link href="/faq">FAQ</Link>
            <Link href="/policies">Policies</Link>
          </div>
          <div>
            <h2 className={styles.h}>Say hello</h2>
            <a href={`mailto:${biz.contactEmail}`}>{biz.contactEmail}</a>
            <Link href="/contact">Contact form</Link>
            {socialLinks.map((item) => (
              <a key={`${item.label}:${item.url}`} href={item.url} rel="noopener noreferrer" target="_blank">
                {item.label}
              </a>
            ))}
          </div>
        </div>
        <div className={styles.legal} data-cms="business.legal">
          <span className={styles.legalMark}>
            © {year} {biz.legalName}
          </span>
          <span>{biz.city}</span>
          <Link href="/policies#privacy">Privacy</Link>
          <Link href="/policies#terms">Terms</Link>
          <Link href="/policies#cookies">Cookies</Link>
          <Link href="/policies#accessibility">Accessibility</Link>
        </div>
      </div>
    </footer>
  );
}
