/**
 * Read-only queries for public pages. Return plain serialisable objects that
 * are safe to pass to client components (no tokens). Addresses are public: the client lists them on the site.
 */
import "server-only";
import { cache } from "react";
import { and, asc, avg, count, desc, eq, gte, like, ne, sql } from "drizzle-orm";
import { cachedPublicQuery } from "@/lib/cache";
import { getDb } from "@/lib/db";
import { addons, eventRsvps, events, experiences, pricingRules, reviews, settings, type Experience } from "@/lib/db/schema";
import { defaultMetaForSlug, type ExperienceMeta } from "@/lib/experience-meta";
import { getAllExperienceMeta } from "@/lib/experience-meta-db";
import { uploadedImagePath, withUploadedImagePaths } from "@/lib/uploaded-images";
import { isSafeHttpUrl } from "@/app/api/_lib/http";
import { getAllReviewSourceUrls } from "@/lib/review-source-urls";
import { getBusinessContent } from "@/lib/site-content-db";
import { todayKey } from "@/lib/time";

export type ExperienceNavItem = Pick<Experience, "id" | "slug" | "name" | "shortName" | "theme">;

export type PublicExperience = Pick<
  Experience,
  | "id" | "slug" | "name" | "shortName" | "tagline" | "summary" | "description" | "theme" | "highlights" | "includes"
  | "goodToKnow" | "media" | "pricingMode" | "durationOptions" | "includedGuests" | "extraGuestCents" | "minGuests"
  | "maxGuests" | "minAge" | "locationArea" | "address" | "cancellationHours" | "leadTimeHours" | "maxAdvanceDays" | "isPlaceholder" | "airbnbUrl" | "waiverRequired"
> & {
  addons: { id: string; name: string; description: string; priceCents: number; pricing: "per_booking" | "per_guest" }[];
  /** A live smart pricing rule covers this experience, so a flat headline price would be untrue. */
  priceVaries?: boolean;
  /** Per-experience display & workflow metadata (videos, hosts, private rate, deliverable toggle, FAQs). */
  meta?: ExperienceMeta;
};

function toPublic(
  e: Experience,
  addonRows: (typeof addons.$inferSelect)[],
  rules: { experienceIds: string[] | null; dateTo: string | null }[],
  meta?: ExperienceMeta,
): PublicExperience {
  const today = todayKey();
  return {
    id: e.id, slug: e.slug, name: e.name, shortName: e.shortName, tagline: e.tagline, summary: e.summary,
    description: e.description, theme: e.theme, highlights: e.highlights, includes: e.includes, goodToKnow: e.goodToKnow,
    media: withUploadedImagePaths(e.media), pricingMode: e.pricingMode, durationOptions: e.durationOptions, includedGuests: e.includedGuests,
    extraGuestCents: e.extraGuestCents, minGuests: e.minGuests, maxGuests: e.maxGuests, minAge: e.minAge,
    locationArea: e.locationArea, address: e.address, cancellationHours: e.cancellationHours, leadTimeHours: e.leadTimeHours,
    maxAdvanceDays: e.maxAdvanceDays, isPlaceholder: e.isPlaceholder, airbnbUrl: e.airbnbUrl, waiverRequired: e.waiverRequired,
    priceVaries: rules.some((r) => (!r.experienceIds?.length || r.experienceIds.includes(e.id)) && (!r.dateTo || r.dateTo >= today)),
    meta: withUploadedImagePaths(meta ?? defaultMetaForSlug(e.slug)),
    addons: addonRows
      .filter((a) => a.active && (a.experienceId === null || a.experienceId === e.id))
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((a) => ({ id: a.id, name: a.name, description: a.description, priceCents: a.priceCents, pricing: a.pricing })),
  };
}

/** Lightweight nav list (no media, descriptions, addons, or metadata blobs). */
async function loadExperienceNav(): Promise<ExperienceNavItem[]> {
  const db = await getDb();
  const [rows, unlistedRows] = await Promise.all([
    db
      .select({
        id: experiences.id,
        slug: experiences.slug,
        name: experiences.name,
        shortName: experiences.shortName,
        theme: experiences.theme,
      })
      .from(experiences)
      .where(eq(experiences.active, true))
      .orderBy(asc(experiences.sortOrder)),
    db
      .select({ key: settings.key })
      .from(settings)
      .where(and(like(settings.key, "expMeta:%"), sql`${settings.value} ->> 'unlisted' = 'true'`)),
  ]);
  const unlistedIds = new Set(unlistedRows.map((r) => r.key.slice("expMeta:".length)));
  return rows.filter((r) => !unlistedIds.has(r.id));
}

const getExperienceNavCached = cachedPublicQuery(loadExperienceNav, ["experiences:nav"], {
  tags: ["experiences"],
  revalidate: 300,
});

/** Header/footer/404 nav items without transferring full experience media or metadata. */
export const getExperienceNav = cache(async (): Promise<ExperienceNavItem[]> => getExperienceNavCached());

/** Everything guests can book, including link-only experiences that no public list shows. */
async function loadBookableExperiences(): Promise<PublicExperience[]> {
  const db = await getDb();
  const [rows, addonRows, rules] = await Promise.all([
    db.select().from(experiences).where(eq(experiences.active, true)).orderBy(asc(experiences.sortOrder)),
    db.select().from(addons).where(eq(addons.active, true)),
    db.select({ experienceIds: pricingRules.experienceIds, dateTo: pricingRules.dateTo }).from(pricingRules).where(eq(pricingRules.active, true)),
  ]);
  const metaMap = await getAllExperienceMeta(rows);
  return rows.map((e) => toPublic(e, addonRows, rules, metaMap.get(e.id)));
}

const getBookableExperiencesCached = cachedPublicQuery(loadBookableExperiences, ["experiences:bookable"], {
  tags: ["experiences"],
  revalidate: 300,
});

const getBookableExperiences = cache(async (): Promise<PublicExperience[]> => getBookableExperiencesCached());

/** The experiences the site lists (menu, home, experience pages, sitemap). */
export const getActiveExperiences = cache(async (): Promise<PublicExperience[]> => {
  return (await getBookableExperiences()).filter((e) => !e.meta?.unlisted);
});

/** One experience for the booking pages, found by its link even when it is link-only. */
export const getPublicExperience = cache(async (slug: string): Promise<PublicExperience | null> => {
  const all = await getBookableExperiences();
  return all.find((e) => e.slug === slug) ?? null;
});

export type PublicReview = {
  id: string; name: string; location: string | null; rating: number; body: string; source: string;
  experienceSlug: string | null; featured: boolean; hostReply: string | null; date: string | null;
  videoUrl: string | null;
  /** Link to the original review (explicit link on the review, or the experience's Airbnb listing for Airbnb reviews). */
  sourceUrl: string | null;
};

async function loadPublishedReviews(experienceId: string, limit: number): Promise<PublicReview[]> {
  const db = await getDb();
  const [rows, sourceUrls] = await Promise.all([
    db
      .select({ r: reviews, slug: experiences.slug, airbnbUrl: experiences.airbnbUrl })
      .from(reviews)
      .leftJoin(experiences, eq(reviews.experienceId, experiences.id))
      .where(and(eq(reviews.status, "published"), experienceId ? eq(reviews.experienceId, experienceId) : undefined))
      .orderBy(desc(reviews.featured), sql`coalesce(${reviews.reviewDate}, ${reviews.createdAt}) desc`)
      .limit(limit),
    getAllReviewSourceUrls(),
  ]);
  return rows.map(({ r, slug, airbnbUrl }) => {
    const rawSourceUrl = sourceUrls.get(r.id) ?? (r.source === "airbnb" ? airbnbUrl : null);
    return {
      id: r.id, name: r.name, location: r.location, rating: r.rating, body: r.body, source: r.source,
      experienceSlug: slug, featured: r.featured, hostReply: r.hostReply, videoUrl: r.videoUrl,
      // Reviews copied in from Airbnb or Google have no date unless one was entered: `createdAt` is only when the
      // row was imported, and showing that would put a made-up month on a real guest's review.
      date: (r.reviewDate ?? (r.source === "direct" ? r.createdAt : null))?.toISOString() ?? null,
      sourceUrl: rawSourceUrl && isSafeHttpUrl(rawSourceUrl) ? rawSourceUrl : null,
    };
  });
}

const getPublishedReviewsCached = cachedPublicQuery(loadPublishedReviews, ["reviews:published"], {
  tags: ["reviews"],
  revalidate: 300,
});

export async function getPublishedReviews(opts: { experienceId?: string; limit?: number } = {}): Promise<PublicReview[]> {
  return getPublishedReviewsCached(opts.experienceId ?? "", opts.limit ?? 200);
}

async function loadRatingSummary(): Promise<{ score: number; count: number }> {
  const db = await getDb();
  const [[nonAirbnb], biz] = await Promise.all([
    db
      .select({ n: count(), avg: avg(reviews.rating) })
      .from(reviews)
      .where(and(eq(reviews.status, "published"), ne(reviews.source, "airbnb"))),
    getBusinessContent(),
  ]);
  const n = Number(nonAirbnb?.n ?? 0);
  const a = Number(nonAirbnb?.avg ?? 0);
  const baseCount = biz.airbnbCount;
  const baseScore = biz.airbnbScore;
  const total = baseCount + n;
  const score = total > 0 ? (baseScore * baseCount + a * n) / total : baseScore;
  return { score: Math.round(score * 100) / 100, count: total };
}

const getRatingSummaryCached = cachedPublicQuery(loadRatingSummary, ["reviews:rating-summary"], {
  tags: ["reviews", "siteContent"],
  revalidate: 300,
});

/**
 * Headline rating. Combines the Airbnb aggregate (107 ratings at 4.98, which
 * we can't import individually) with all non-Airbnb published reviews (direct,
 * Google, Viator, etc.) so manually added Google/Viator reviews count too.
 */
export const getRatingSummary = cache(async (): Promise<{ score: number; count: number }> => getRatingSummaryCached());

export type PublicEvent = {
  id: string; slug: string; title: string; summary: string; description: string; startAt: string; endAt: string;
  venue: string; address: string; imageUrl: string | null; meetupUrl: string | null; externalTicketUrl: string | null;
  rsvpEnabled: boolean; priceCents: number; capacity: number | null; spotsLeft: number | null; status: string;
};

async function loadUpcomingEvents(limit: number): Promise<PublicEvent[]> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(events)
    .where(and(eq(events.status, "published"), gte(events.endAt, new Date())))
    .orderBy(asc(events.startAt))
    .limit(limit);
  return Promise.all(rows.map((e) => toPublicEvent(e)));
}

const getUpcomingEventsCached = cachedPublicQuery(loadUpcomingEvents, ["events:upcoming"], {
  tags: ["events"],
  revalidate: 120,
});

export async function getUpcomingEvents(limit = 20): Promise<PublicEvent[]> {
  return getUpcomingEventsCached(limit);
}

async function loadPublicEvent(slug: string): Promise<PublicEvent | null> {
  const db = await getDb();
  const [e] = await db.select().from(events).where(eq(events.slug, slug)).limit(1);
  if (!e || e.status === "draft") return null;
  return toPublicEvent(e);
}

const getPublicEventCached = cachedPublicQuery(loadPublicEvent, ["events:by-slug"], {
  tags: ["events"],
  revalidate: 120,
});

export const getPublicEvent = cache(async (slug: string): Promise<PublicEvent | null> => getPublicEventCached(slug));

async function toPublicEvent(e: typeof events.$inferSelect): Promise<PublicEvent> {
  let spotsLeft: number | null = null;
  if (e.capacity != null) {
    const db = await getDb();
    const going = await db
      .select({ guests: eventRsvps.guests })
      .from(eventRsvps)
      .where(and(eq(eventRsvps.eventId, e.id), eq(eventRsvps.status, "going")));
    spotsLeft = Math.max(0, e.capacity - going.reduce((s, r) => s + r.guests, 0));
  }
  return {
    id: e.id, slug: e.slug, title: e.title, summary: e.summary, description: e.description,
    startAt: e.startAt.toISOString(), endAt: e.endAt.toISOString(), venue: e.venue, address: e.address,
    imageUrl: e.imageUrl ? uploadedImagePath(e.imageUrl) : null, meetupUrl: e.meetupUrl, externalTicketUrl: e.externalTicketUrl, rsvpEnabled: e.rsvpEnabled,
    priceCents: e.priceCents, capacity: e.capacity, spotsLeft, status: e.status,
  };
}
