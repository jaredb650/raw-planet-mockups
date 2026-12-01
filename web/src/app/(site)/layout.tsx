import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";
import { getActiveExperiences } from "@/lib/queries/public";
import { PreviewBridge } from "@/components/site/PreviewBridge";
import { SiteAnalytics } from "@/components/site/SiteAnalytics";
import { getBusinessContent, getPreviewMode } from "@/lib/site-content-view";
import styles from "./site.module.css";

// Public pages read live data (events, reviews, prices the host edits in admin).
export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [exps, business, preview] = await Promise.all([getActiveExperiences(), getBusinessContent(), getPreviewMode()]);
  const experiences = exps.map((e) => ({ slug: e.slug, name: e.name, shortName: e.shortName }));
  return (
    <div data-site>
      <a href="#main" className={styles.skip}>
        Skip to content
      </a>
      <SiteHeader experiences={experiences} />
      <main id="main" tabIndex={-1} className={styles.main}>
        {children}
      </main>
      <SiteFooter experiences={experiences} business={business} />
      {preview ? <PreviewBridge kind={preview.kind} /> : null}
      {/* Visitor stats only on the Vercel deploy (the script is served by Vercel), and never for the owner's editor preview. */}
      {!preview && process.env.VERCEL === "1" ? <SiteAnalytics /> : null}
    </div>
  );
}
