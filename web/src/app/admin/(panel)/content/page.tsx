import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { getAllSiteContent, type SiteContentSection } from "@/lib/site-content-db";
import { ActionForm, ConfirmSubmit } from "@/components/admin/ActionForm";
import { Icon } from "@/components/admin/Icon";
import { FaqContentEditor, PoliciesContentEditor, WaiverContentEditor } from "@/components/admin/LegalContentEditors";
import { PageHeader, Panel } from "@/components/admin/PageHeader";
import {
  BusinessContentEditor,
  HomeContentEditor,
  HostContentEditor,
  PagesContentEditor,
} from "@/components/admin/SiteContentEditors";
import {
  resetSiteContentSectionAction,
  saveBusinessContentAction,
  saveFaqContentAction,
  saveHomeContentAction,
  saveHostContentAction,
  savePagesContentAction,
  savePoliciesContentAction,
  saveWaiverContentAction,
} from "./actions";
import a from "@/components/admin/admin.module.css";
import c from "@/components/admin/content.module.css";

export const metadata = { title: "Website & legal" };

type TabDef = {
  id: SiteContentSection;
  label: string;
  previewHref: string;
  previewLabel: string;
  desc: string;
};

const TABS: TabDef[] = [
  {
    id: "host",
    label: "Host & about",
    previewHref: "/about",
    previewLabel: "View About page",
    desc: "Edit Alex's bio, headline (“Hi, I'm Alex.”), host photos, Worked with / Styles / Sessions in rows, co-hosts, and About page story.",
  },
  {
    id: "home",
    label: "Home & photos",
    previewHref: "/",
    previewLabel: "View Home page",
    desc: "Update the hero headline, hero photos, quick stats, and section descriptions on the main landing page.",
  },
  {
    id: "pages",
    label: "Pages",
    previewHref: "/groups",
    previewLabel: "View Groups page",
    desc: "Edit copy and photos across Experiences, Groups & custom inquiries, Community events, Contact, Gift cards, Reviews, Book, and Manage pages.",
  },
  {
    id: "faq",
    label: "FAQs",
    previewHref: "/faq",
    previewLabel: "View FAQ page",
    desc: "Add, edit, reorder, or remove questions and answers, and choose which ones appear on the Home page.",
  },
  {
    id: "policies",
    label: "Policies & legal",
    previewHref: "/policies",
    previewLabel: "View Policies page",
    desc: "Edit Cancellation policy, Studio safety, Gift card terms, Terms of Service, Privacy Policy, Cookie Policy, Accessibility statement, and last-updated date.",
  },
  {
    id: "waiver",
    label: "Waiver & agreements",
    previewHref: "/policies#terms",
    previewLabel: "View Terms",
    desc: "Edit the bilingual (English & Spanish) Participation & Recording Release waiver that guests sign before attending.",
  },
  {
    id: "business",
    label: "Brand & links",
    previewHref: "/contact",
    previewLabel: "View Contact page",
    desc: "Update business/legal entity name, public contact email, footer tagline, Instagram & social profiles, custom external links, Meetup group URL, and Airbnb rating baseline. Changes update the website and outgoing emails.",
  },
];

const TAB_MAP = new Map<string, TabDef>(TABS.map((t) => [t.id, t]));

export default async function SiteContentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const [sp, content] = await Promise.all([searchParams, getAllSiteContent()]);
  const rawTab = Array.isArray(sp.tab) ? sp.tab[0] : sp.tab;
  const activeTab: TabDef = (rawTab && TAB_MAP.get(rawTab)) || TABS[0];

  return (
    <div className={`${a.page} ${a.pageNarrow}`}>
      <PageHeader
        title="Website & legal"
        sub="Edit public text, host bio, photos, FAQs, policies, and waivers. Changes go live immediately."
        actions={
          <div className={c.previewBar}>
            <a href={activeTab.previewHref} target="_blank" rel="noreferrer" className={`${a.btn} ${a.btnSm}`}>
              <Icon name="external" size={15} /> {activeTab.previewLabel}
            </a>
            <Link href="/admin/experiences" className={`${a.btn} ${a.btnSm} ${a.btnGhost}`}>
              Edit experiences
            </Link>
          </div>
        }
      />

      <nav className={a.tabs} aria-label="Website content sections">
        {TABS.map((t) => {
          const isCurrent = t.id === activeTab.id;
          return (
            <Link
              key={t.id}
              href={`/admin/content?tab=${t.id}`}
              className={`${a.tab} ${isCurrent ? a.tabActive : ""}`}
              aria-current={isCurrent ? "page" : undefined}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>

      <p className={a.hint} style={{ margin: "12px 0 18px" }}>
        {activeTab.desc}
      </p>

      <div className={a.stack}>
        {activeTab.id === "host" && (
          <HostContentEditor key={JSON.stringify(content.host)} initial={content.host} action={saveHostContentAction} />
        )}
        {activeTab.id === "home" && (
          <HomeContentEditor key={JSON.stringify(content.home)} initial={content.home} action={saveHomeContentAction} />
        )}
        {activeTab.id === "pages" && (
          <PagesContentEditor key={JSON.stringify(content.pages)} initial={content.pages} action={savePagesContentAction} />
        )}
        {activeTab.id === "faq" && (
          <FaqContentEditor key={JSON.stringify(content.faq)} initial={content.faq} action={saveFaqContentAction} />
        )}
        {activeTab.id === "policies" && (
          <PoliciesContentEditor key={JSON.stringify(content.policies)} initial={content.policies} action={savePoliciesContentAction} />
        )}
        {activeTab.id === "waiver" && (
          <WaiverContentEditor key={JSON.stringify(content.waiver)} initial={content.waiver} action={saveWaiverContentAction} />
        )}
        {activeTab.id === "business" && (
          <BusinessContentEditor key={JSON.stringify(content.business)} initial={content.business} action={saveBusinessContentAction} />
        )}

        <Panel title="Reset this tab to original defaults">
          <div className={a.panelBody}>
            <p className={a.hint} style={{ margin: "0 0 12px" }}>
              Want to undo your edits on <strong>{activeTab.label}</strong> and return to the original launch copy and photos? Other tabs won&rsquo;t be affected.
            </p>
            <ActionForm action={resetSiteContentSectionAction} className={a.row}>
              <input type="hidden" name="section" value={activeTab.id} />
              <ConfirmSubmit
                confirmLabel={`Reset ${activeTab.label}`}
                question={`Restore ${activeTab.label} to defaults?`}
                className={`${a.btn} ${a.btnSm} ${a.btnDanger}`}
              >
                Reset {activeTab.label} to defaults
              </ConfirmSubmit>
            </ActionForm>
          </div>
        </Panel>
      </div>
    </div>
  );
}
