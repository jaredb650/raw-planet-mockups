/** schema.org builders shared by pages. */
import { BUSINESS, siteUrl } from "@/lib/config";
import { isInquiryOnly } from "@/lib/experience-meta";
import type { PublicEvent, PublicExperience, PublicReview } from "@/lib/queries/public";
import { publicImageForMeta, sameAsUrlsFromBusiness, type BusinessContent } from "@/lib/site-content";
import { fromPriceCents } from "./format";

export const ORG_ID = `${siteUrl("/")}#business`;

export function businessJsonLd(
  rating: { score: number; count: number },
  image: string,
  biz?: Partial<BusinessContent>,
  founderName?: string,
) {
  const resolvedImage = publicImageForMeta(image, siteUrl);
  const sameAs = sameAsUrlsFromBusiness(biz);
  return {
    "@context": "https://schema.org",
    "@type": "EntertainmentBusiness",
    "@id": ORG_ID,
    name: biz?.name ?? BUSINESS.name,
    legalName: biz?.legalName ?? BUSINESS.legalName,
    url: siteUrl("/"),
    ...(resolvedImage ? { image: resolvedImage } : {}),
    logo: siteUrl("/brand/logo-mark.png"),
    email: biz?.contactEmail ?? BUSINESS.contactEmail,
    description:
      biz?.footerTagline ||
      "Music production, DJ and meditation experiences in New York City with producer Alex Gentil. No experience needed.",
    areaServed: { "@type": "City", name: "New York" },
    address: { "@type": "PostalAddress", addressLocality: "New York", addressRegion: "NY", addressCountry: "US" },
    knowsLanguage: ["en", "es"],
    founder: { "@type": "Person", name: founderName ?? "Alexander Gentil" },
    ...(sameAs.length ? { sameAs } : {}),
    aggregateRating: { "@type": "AggregateRating", ratingValue: rating.score, reviewCount: rating.count, bestRating: 5 },
  };
}

/** Tells search engines the site's own name (shown above the address in results) and who runs it. */
export function websiteJsonLd(biz?: Partial<BusinessContent>) {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${siteUrl("/")}#website`,
    url: siteUrl("/"),
    name: biz?.name ?? BUSINESS.name,
    alternateName: biz?.shortName ?? BUSINESS.shortName,
    inLanguage: "en-US",
    publisher: { "@id": ORG_ID },
  };
}

export function reviewJsonLd(r: PublicReview) {
  return {
    "@type": "Review",
    author: { "@type": "Person", name: r.name },
    reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5 },
    reviewBody: r.body,
    ...(r.date ? { datePublished: r.date.slice(0, 10) } : {}),
  };
}

export function experienceJsonLd(
  e: PublicExperience,
  opts: { images: string[]; rating: { score: number; count: number } | null; reviews: PublicReview[] },
) {
  const url = siteUrl(`/experiences/${e.slug}`);
  const jsonImages = opts.images
    .filter((i) => !i.startsWith("data:"))
    .map((i) => (/^https?:\/\//i.test(i) ? i : siteUrl(i)));
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${url}#product`,
    name: e.name,
    description: e.summary || e.description,
    url,
    ...(jsonImages.length ? { image: jsonImages } : {}),
    brand: { "@type": "Brand", name: BUSINESS.name },
    category: "Experience",
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: "USD",
      lowPrice: (fromPriceCents(e) / 100).toFixed(2),
      highPrice: (Math.max(0, ...e.durationOptions.map((o) => o.priceCents)) / 100).toFixed(2),
      offerCount: e.durationOptions.length,
      // Not bookable online while its dates are being set: don't tell search engines it's in stock.
      availability: isInquiryOnly(e) ? "https://schema.org/PreOrder" : "https://schema.org/InStock",
      url: `${url}#book`,
      seller: { "@id": ORG_ID },
    },
    ...(opts.rating
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: opts.rating.score,
            reviewCount: opts.rating.count,
            bestRating: 5,
          },
        }
      : {}),
    ...(opts.reviews.length ? { review: opts.reviews.slice(0, 5).map(reviewJsonLd) } : {}),
  };
}

export function eventJsonLd(ev: PublicEvent, image: string) {
  const url = siteUrl(`/events/${ev.slug}`);
  const offerUrl = ev.meetupUrl || ev.externalTicketUrl || url;
  const resolvedImage = image && !image.startsWith("data:") ? (/^https?:\/\//i.test(image) ? image : siteUrl(image)) : null;
  return {
    "@context": "https://schema.org",
    "@type": "Event",
    name: ev.title,
    description: ev.summary || ev.description,
    startDate: ev.startAt,
    endDate: ev.endAt,
    url,
    ...(resolvedImage ? { image: [resolvedImage] } : {}),
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    eventStatus: ev.status === "cancelled" ? "https://schema.org/EventCancelled" : "https://schema.org/EventScheduled",
    location: {
      "@type": "Place",
      name: ev.venue || BUSINESS.name,
      address: { "@type": "PostalAddress", streetAddress: ev.address || undefined, addressLocality: "New York", addressRegion: "NY", addressCountry: "US" },
    },
    organizer: { "@type": "Organization", "@id": ORG_ID, name: BUSINESS.name, url: siteUrl("/") },
    offers: {
      "@type": "Offer",
      price: (ev.priceCents / 100).toFixed(2),
      priceCurrency: "USD",
      url: offerUrl,
      availability: ev.spotsLeft === 0 ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
    },
    ...(ev.capacity != null ? { maximumAttendeeCapacity: ev.capacity } : {}),
    ...(ev.spotsLeft != null ? { remainingAttendeeCapacity: ev.spotsLeft } : {}),
  };
}

export function breadcrumbJsonLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: siteUrl(it.path) })),
  };
}
