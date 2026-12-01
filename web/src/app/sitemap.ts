import type { MetadataRoute } from "next";
import { photosFor } from "@/components/site/media";
import { siteUrl } from "@/lib/config";
import { getActiveExperiences, getUpcomingEvents } from "@/lib/queries/public";

// Reads live experiences and events, so build it per request (cached by the CDN headers Next sets).
export const dynamic = "force-dynamic";

type Entry = MetadataRoute.Sitemap[number];

const absolute = (src: string) => (/^https?:\/\//i.test(src) ? src : siteUrl(src));

/**
 * No `lastModified`: nothing here records when a page last changed, and a date that is always
 * "now" teaches search engines to ignore the field.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [experiences, events] = await Promise.all([getActiveExperiences(), getUpcomingEvents(50)]);
  const page = (path: string, priority: number, changeFrequency: Entry["changeFrequency"] = "monthly"): Entry => ({
    url: siteUrl(path),
    changeFrequency,
    priority,
  });
  return [
    page("/", 1, "weekly"),
    page("/experiences", 0.9, "weekly"),
    ...experiences.map((e) => ({
      ...page(`/experiences/${e.slug}`, 0.9, "weekly"),
      // The experience's own photos, for image search.
      images: photosFor(e)
        .slice(0, 8)
        .map((p) => p.src)
        .filter((src) => !src.startsWith("data:"))
        .map(absolute),
    })),
    page("/book", 0.8, "weekly"),
    page("/gift-cards", 0.7),
    page("/groups", 0.7),
    page("/events", 0.7, "weekly"),
    ...events.map((ev) => page(`/events/${ev.slug}`, 0.5, "weekly")),
    page("/reviews", 0.6, "weekly"),
    page("/faq", 0.6),
    page("/about", 0.5),
    page("/contact", 0.4),
    page("/policies", 0.3, "yearly"),
  ];
}
