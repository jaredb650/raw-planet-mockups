/**
 * Open Graph defaults for public pages.
 *
 * Next replaces (never merges) a parent's `openGraph` when a page sets its own, so a page that
 * only declared `openGraph: { url }` lost the share image, site name and type. Every public
 * page builds its `openGraph` from here instead, which keeps link previews (iMessage, WhatsApp,
 * Instagram, Slack) complete.
 */
import type { Metadata } from "next";
import defaultCard from "@/app/opengraph-image.jpg";
import { BUSINESS } from "@/lib/config";

type OpenGraph = NonNullable<Metadata["openGraph"]>;

/** The site-wide share card at app/opengraph-image.jpg (made by scripts/share-card.tsx). */
export const DEFAULT_OG_IMAGE = {
  // Imported, not typed out, so the address carries a fingerprint of the file. WhatsApp and iMessage
  // keep a preview for as long as its address stays the same; a redrawn card needs a new one to be seen.
  url: defaultCard.src,
  width: 1200,
  height: 630,
  type: "image/jpeg",
  alt: `${BUSINESS.name}: music experiences in New York City. Make a track, learn to DJ or join a sound meditation.`,
} as const;

export function pageOpenGraph(url: string, extra: Partial<OpenGraph> = {}): OpenGraph {
  return { type: "website", siteName: BUSINESS.name, locale: "en_US", url, images: [DEFAULT_OG_IMAGE], ...extra } as OpenGraph;
}

/** About how much of a title a search result shows before cutting it off. */
const TITLE_MAX = 60;

/**
 * A page's `<title>`: the wording, then the brand while it still fits in a search result.
 * Tries the full name, then the short one, then none. Wording that already names the
 * brand is used as it is.
 */
export function pageTitle(text: string): { absolute: string } {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.toLowerCase().includes(BUSINESS.shortName.toLowerCase())) return { absolute: clean };
  const branded = [`${clean} · ${BUSINESS.name}`, `${clean} · ${BUSINESS.shortName}`];
  return { absolute: branded.find((t) => t.length <= TITLE_MAX) ?? clean };
}

/** Adds "in NYC" to a name that doesn't already say where it happens. */
export function withCity(name: string): string {
  return /\b(nyc|new york|brooklyn|manhattan|queens|bronx|harlem)\b/i.test(name) ? name : `${name} in NYC`;
}

/**
 * A meta description of `lead` plus as many of the short `facts` (price, length) as fit
 * in a search result. The lead is never cut short to make room for a fact.
 */
export function descriptionWithFacts(lead: string, facts: string[], max = 160): string {
  const clean = lead.replace(/\s+/g, " ").trim();
  for (let n = facts.length; n > 0; n--) {
    const full = `${clean} ${facts.slice(0, n).join(" · ")}.`;
    if (full.length <= max) return full;
  }
  return metaDescription(clean, max);
}

/** Trim copy to a meta-description length without cutting a word in half. */
export function metaDescription(text: string, max = 160): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const stop = cut.lastIndexOf(" ");
  return `${(stop > max * 0.6 ? cut.slice(0, stop) : cut).replace(/[\s,;:.–—-]+$/, "")}…`;
}
