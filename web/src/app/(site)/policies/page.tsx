import type { Metadata } from "next";
import Link from "next/link";
import { Fragment } from "react";
import { JsonLd } from "@/components/site/JsonLd";
import { PageHeader } from "@/components/site/PageHeader";
import { breadcrumbJsonLd } from "@/components/site/schema";
import { getStringSetting } from "@/lib/automation/settings";
import { MAX_CUSTOMER_RESCHEDULES } from "@/lib/booking/service";
import { getActiveExperiences } from "@/lib/queries/public";
import { parseInlineTokens, parsePolicyBlocks, type CookieRow } from "@/lib/site-content";
import { getBusinessContent, getPoliciesContent } from "@/lib/site-content-view";
import styles from "./policies.module.css";
import { pageOpenGraph } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Policies: terms, privacy, cookies & cancellations",
  description:
    "Cancellation and refund policy, gift card terms, Terms of Service, Privacy Policy, Cookie Policy, and Accessibility Statement for Raw Planet Experiences in New York City.",
  alternates: { canonical: "/policies" },
  openGraph: pageOpenGraph("/policies"),
};

function InlineRich({ text }: { text: string }) {
  const tokens = parseInlineTokens(text);
  return (
    <>
      {tokens.map((tok, i) => {
        if (tok.kind === "strong") return <strong key={i}>{tok.text}</strong>;
        if (tok.kind === "code") return <code key={i}>{tok.text}</code>;
        if (tok.kind === "link") {
          if (tok.href.startsWith("/")) {
            return (
              <Link key={i} href={tok.href} className="link">
                {tok.label}
              </Link>
            );
          }
          const isExternal = /^https?:\/\//i.test(tok.href);
          return (
            <a
              key={i}
              href={tok.href}
              className="link"
              {...(isExternal ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            >
              {tok.label}
            </a>
          );
        }
        return <Fragment key={i}>{tok.text}</Fragment>;
      })}
    </>
  );
}

function CookiesTable({ rows }: { rows: CookieRow[] }) {
  if (!rows.length) return null;
  return (
    <div className={styles.tableWrap} role="region" aria-label="Cookies and browser storage used" tabIndex={0} data-cms="policies.cookies">
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Technology</th>
            <th scope="col">Purpose</th>
            <th scope="col">Type</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={`${i}-${r.technology}`}>
              <th scope="row">
                <InlineRich text={r.technology} />
              </th>
              <td>
                <InlineRich text={r.purpose} />
              </td>
              <td>
                <InlineRich text={r.type} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default async function PoliciesPage() {
  const [experiences, postalAddress, hostPhone, policies, business] = await Promise.all([
    getActiveExperiences(),
    getStringSetting("postalAddress"),
    getStringSetting("hostPhone"),
    getPoliciesContent(),
    getBusinessContent(),
  ]);
  const max: number = MAX_CUSTOMER_RESCHEDULES;
  const times = max === 1 ? "once" : max === 2 ? "twice" : `${max} times`;
  const tokens: Record<string, string> = {
    legalName: business.legalName,
    businessName: business.name,
    contactEmail: business.contactEmail,
    city: business.city,
    rescheduleLimit: times,
  };

  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Policies", path: "/policies" },
        ])}
      />
      <PageHeader crumbs={[{ name: "Policies" }]} title={policies.title} lede={policies.lede} cms="policies.header" />
      <div className={`wrap ${styles.layout}`}>
        <nav className={styles.toc} aria-label="On this page">
          <ul>
            {policies.sections.map((sec) => (
              <li key={sec.id}>
                <a href={`#${sec.id}`}>{sec.navLabel}</a>
              </li>
            ))}
          </ul>
        </nav>
        <div className={styles.body}>
          {policies.sections.map((sec, sIdx) => {
            const blocks = parsePolicyBlocks(sec.body, tokens);
            const hasExplicitCookies = blocks.some((b) => b.kind === "cookiesTable");
            const isLast = sIdx === policies.sections.length - 1;
            return (
              <section key={sec.id} id={sec.id} aria-labelledby={`${sec.id}-title`} data-cms={`policies.section.${sec.id}`}>
                <h2 id={`${sec.id}-title`}>{sec.title}</h2>

                {sec.showCancellationTable && experiences.length ? (
                  <div className={styles.tableWrap} role="region" aria-label="Free cancellation by experience" tabIndex={0}>
                    <table className={styles.table}>
                      <thead>
                        <tr>
                          <th scope="col">Experience</th>
                          <th scope="col">Free cancellation &amp; changes until</th>
                        </tr>
                      </thead>
                      <tbody>
                        {experiences.map((e) => (
                          <tr key={e.slug}>
                            <th scope="row">
                              <Link href={`/experiences/${e.slug}`}>{e.shortName}</Link>
                            </th>
                            <td>{e.cancellationHours} hours before the start time</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}

                {blocks.map((block, bIdx) => {
                  if (block.kind === "h3") return <h3 key={bIdx}>{block.text}</h3>;
                  if (block.kind === "cookiesTable") return <CookiesTable key={bIdx} rows={policies.cookiesTable} />;
                  if (block.kind === "ul") {
                    return (
                      <ul key={bIdx}>
                        {block.items.map((item, iIdx) => (
                          <li key={iIdx}>
                            <InlineRich text={item} />
                          </li>
                        ))}
                      </ul>
                    );
                  }
                  return (
                    <p key={bIdx}>
                      <InlineRich text={block.text} />
                    </p>
                  );
                })}

                {sec.showCookiesTable && !hasExplicitCookies ? <CookiesTable rows={policies.cookiesTable} /> : null}

                {sec.showContactBox ? (
                  <div className={styles.addressBox} data-cms="business.legal">
                    <p>
                      <strong>{business.legalName}</strong> (doing business as {business.name})
                    </p>
                    {postalAddress ? <p>{postalAddress}</p> : <p>{business.city}, USA</p>}
                    <p>
                      Email:{" "}
                      <a href={`mailto:${business.contactEmail}`} className="link">
                        {business.contactEmail}
                      </a>
                      {hostPhone ? <> &middot; Phone: {hostPhone}</> : null}
                    </p>
                  </div>
                ) : null}

                {isLast ? (
                  <p className={styles.updated}>
                    Last updated: {policies.lastUpdated}. Have a question before you book?{" "}
                    <Link href="/contact" className="link">
                      Send us a message
                    </Link>
                    .
                  </p>
                ) : null}
              </section>
            );
          })}
        </div>
      </div>
    </>
  );
}
