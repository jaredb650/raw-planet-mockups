import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { DOCS, DOC_CATEGORIES, LEGACY_TAB_TO_DOC } from "@/lib/cms/docs";
import { getLegalStatus, getOverview, listRecentActivity } from "@/lib/cms/store";
import { Icon } from "@/components/admin/Icon";
import { PageHeader, Panel } from "@/components/admin/PageHeader";
import a from "@/components/admin/admin.module.css";
import c from "@/components/admin/cms/cms.module.css";

export const metadata = { title: "Website & legal" };

const KIND: Record<string, string> = { publish: "Published", restore: "Brought back an earlier version of" };

export default async function SiteContentHub({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const sp = await searchParams;
  const tab = Array.isArray(sp.tab) ? sp.tab[0] : sp.tab;
  if (tab && LEGACY_TAB_TO_DOC[tab]) redirect(`/admin/content/${LEGACY_TAB_TO_DOC[tab]}`);

  const [overview, activity, policies, waiver] = await Promise.all([getOverview(), listRecentActivity(8), getLegalStatus("policies"), getLegalStatus("waiver")]);
  const byId = new Map(overview.map((o) => [o.id, o]));
  const legalStatus: Record<string, Awaited<ReturnType<typeof getLegalStatus>>> = { policies, waiver };
  const drafts = overview.filter((o) => o.draftChanges > 0).length;

  return (
    <div className={`${a.page}`} style={{ maxWidth: 1180 }}>
      <PageHeader
        title="Website & legal"
        sub="Change the words and photos on your website. You see every change on the real page before it goes live."
        actions={
          <a href="/" target="_blank" rel="noreferrer" className={`${a.btn} ${a.btnSm}`}>
            <Icon name="external" size={15} /> Open my website
          </a>
        }
      />

      <div className={c.hubIntro}>
        <span className={c.hubIntroIcon}>
          <Icon name="pencil" size={18} />
        </span>
        <div>
          <strong>How it works</strong>
          <ol>
            <li>
              <strong>Pick a page</strong> below and type. A live preview beside you shows exactly how it will look.
            </li>
            <li>
              <strong>Your edits save as a private draft.</strong> Visitors keep seeing the current website.
            </li>
            <li>
              <strong>Review &amp; publish</strong> when you&rsquo;re happy. Changed your mind later? History brings back any earlier version.
            </li>
          </ol>
        </div>
      </div>

      {drafts > 0 ? (
        <p className={`${c.banner} ${c.bannerWarn}`} style={{ marginBottom: 22 }}>
          <span>
            <strong>
              {drafts === 1 ? "1 page has" : `${drafts} pages have`} changes that aren&rsquo;t live yet.
            </strong>{" "}
            Open {drafts === 1 ? "it" : "them"} to publish or discard.
          </span>
        </p>
      ) : null}

      {DOC_CATEGORIES.map((cat) => (
        <section key={cat.id} className={c.hubGroup} aria-labelledby={`cat-${cat.id}`}>
          <div className={c.hubGroupHead}>
            <h2 id={`cat-${cat.id}`}>{cat.title}</h2>
            <p>{cat.about}</p>
          </div>
          <div className={c.cards}>
            {DOCS.filter((d) => d.category === cat.id).map((d) => {
              const o = byId.get(d.id);
              const legal = d.legal ? legalStatus[d.section] : undefined;
              return (
                <Link key={d.id} href={`/admin/content/${d.id}`} className={c.card}>
                  <span className={c.cardIcon}>
                    <Icon name={d.icon} size={19} />
                  </span>
                  <span className={c.cardTitle}>
                    {d.title}
                    {o && o.draftChanges > 0 ? (
                      <span className={c.chipDraft}>
                        <span className={c.dot} />
                        {o.draftChanges === 1 ? "1 unpublished change" : `${o.draftChanges} unpublished changes`}
                      </span>
                    ) : null}
                  </span>
                  <span className={c.cardBlurb}>{d.blurb}</span>
                  <span className={c.cardMeta}>
                    {o?.lastPublished ? `Last published ${o.lastPublished}` : "Original launch version"}
                    {legal ? (
                      <>
                        {" · "}
                        {legal.state === "current" ? `Lawyer reviewed ${legal.when}` : legal.state === "stale" ? "Changed since lawyer review" : "Not yet reviewed by a lawyer"}
                      </>
                    ) : null}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      ))}

      <section className={c.hubGroup}>
        <Panel title="Recent changes">
          {activity.length ? (
            <ul className={c.activity}>
              {activity.map((r) => (
                <li key={`${r.section}-${r.id}`}>
                  <span className={c.activityWhat}>
                    {KIND[r.kind] ?? "Changed"} <Link href={`/admin/content/${r.docId}`}>{r.docTitle}</Link>
                    <span className={a.muted}>: {r.summary}</span>
                    {r.note ? <span className={a.muted}> (“{r.note}”)</span> : null}
                  </span>
                  <span className={c.activityWhen}>{r.when}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={a.empty}>Nothing has been changed yet. When you publish something, it shows up here with the date and time, and you can go back to it from that page&rsquo;s History.</p>
          )}
        </Panel>
      </section>

      <section className={c.hubGroup}>
        <Panel title="Edited somewhere else">
          <ul className={a.list}>
            <li className={a.listRow}>
              <div className={a.listMain}>
                <div className={a.listTitle}>Each experience</div>
                <div className={a.listMeta}>Descriptions, prices, photos, videos and cancellation cutoffs.</div>
              </div>
              <Link href="/admin/experiences" className={`${a.btn} ${a.btnSm}`}>
                Experiences
              </Link>
            </li>
            <li className={a.listRow}>
              <div className={a.listMain}>
                <div className={a.listTitle}>Guest reviews</div>
                <div className={a.listMeta}>Approve, hide, feature or add reviews.</div>
              </div>
              <Link href="/admin/reviews" className={`${a.btn} ${a.btnSm}`}>
                Reviews
              </Link>
            </li>
            <li className={a.listRow}>
              <div className={a.listMain}>
                <div className={a.listTitle}>Community events</div>
                <div className={a.listMeta}>Add meetups, dates and ticket links.</div>
              </div>
              <Link href="/admin/events" className={`${a.btn} ${a.btnSm}`}>
                Events
              </Link>
            </li>
            <li className={a.listRow}>
              <div className={a.listMain}>
                <div className={a.listTitle}>Mailing address &amp; phone</div>
                <div className={a.listMeta}>Shown in the policies contact box and at the bottom of marketing emails.</div>
              </div>
              <Link href="/admin/settings" className={`${a.btn} ${a.btnSm}`}>
                Settings
              </Link>
            </li>
          </ul>
        </Panel>
      </section>
    </div>
  );
}
