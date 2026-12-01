/**
 * Open Graph defaults for public pages.
 *
 * Next replaces (never merges) a parent's `openGraph` when a page sets its own, so a page that
 * only declared `openGraph: { url }` lost the share image, site name and type. Every public
 * page builds its `openGraph` from here instead, which keeps link previews (iMessage, WhatsApp,
 * Instagram, Slack) complete.
 */
import type { Metadata } from "next";
import { BUSINESS } from "@/lib/config";

type OpenGraph = NonNullable<Metadata["openGraph"]>;

/** The share card at app/opengraph-image.jpg (source: scripts/og-card.html). */
export const DEFAULT_OG_IMAGE = {
  url: "/opengraph-image.jpg",
  width: 1200,
  height: 630,
  type: "image/jpeg",
  alt: `${BUSINESS.name}: music production, DJ and meditation experiences in New York City`,
} as const;

export function pageOpenGraph(url: string, extra: Partial<OpenGraph> = {}): OpenGraph {
  return { type: "website", siteName: BUSINESS.name, locale: "en_US", url, images: [DEFAULT_OG_IMAGE], ...extra } as OpenGraph;
}

/** Trim copy to a meta-description length without cutting a word in half. */
export function metaDescription(text: string, max = 160): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const stop = cut.lastIndexOf(" ");
  return `${(stop > max * 0.6 ? cut.slice(0, stop) : cut).replace(/[\s,;:.–—-]+$/, "")}…`;
}
