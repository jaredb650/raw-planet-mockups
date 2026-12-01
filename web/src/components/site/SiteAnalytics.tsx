"use client";

/**
 * Cookieless page-view stats (Vercel Web Analytics) for the public site.
 *
 * Booking, manage, waiver, review and gift-card links carry a private access token, so those pages are never
 * reported, and every other page view is sent without its query string (campaign `utm_*` tags excepted).
 */
import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";

const PRIVATE = /^\/(admin|api|checkout|unsubscribe)(\/|$)|^\/(booking|manage|waiver|review)\/.|^\/gift-cards\/success(\/|$)/;

export function scrubAnalyticsUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw, "https://placeholder.invalid");
  } catch {
    return null;
  }
  if (PRIVATE.test(url.pathname)) return null;
  const keep = new URLSearchParams();
  for (const [k, v] of url.searchParams) if (/^utm_(source|medium|campaign|content|term)$/.test(k)) keep.set(k, v.slice(0, 80));
  const query = keep.toString();
  const path = `${url.pathname}${query ? `?${query}` : ""}`;
  return /^https?:\/\//i.test(raw) ? `${url.origin}${path}` : path;
}

function beforeSend(event: BeforeSendEvent): BeforeSendEvent | null {
  const url = scrubAnalyticsUrl(event.url);
  return url ? { ...event, url } : null;
}

export function SiteAnalytics() {
  return <Analytics beforeSend={beforeSend} />;
}
