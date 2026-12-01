/**
 * What goes on each page's share card (lib/share-card.tsx draws it), and the plumbing
 * around it: where the photo comes from, the image address, and the HTTP response.
 */
import "server-only";
import { createHash } from "node:crypto";
import { lookup } from "node:dns/promises";
import { durationLabel, groupLabel, priceLabel, themeOf } from "@/components/site/format";
import { cardPhotoFor, SITE_MEDIA } from "@/components/site/media";
import { isInquiryOnly } from "@/lib/experience-meta";
import { isPrivateIp } from "@/lib/feeds";
import { formatMoney } from "@/lib/money";
import type { PublicEvent, PublicExperience } from "@/lib/queries/public";
import { renderShareCard, SHARE_CARD, type ShareCard } from "@/lib/share-card";
import { fmt, fmtTimeRange } from "@/lib/time";
import { UPLOADS_PREFIX } from "@/lib/uploaded-images";
import { findUploadedImage } from "@/lib/uploaded-images-db";

export type ShareCardSpec = Omit<ShareCard, "photo"> & { photoSrc: string | null; alt: string };

export function experienceShareCard(e: PublicExperience): ShareCardSpec {
  const photo = cardPhotoFor(e);
  return {
    photoSrc: photo.src,
    alt: `${e.name}: ${photo.alt || "Raw Planet Experiences in New York City"}`,
    accent: themeOf(e),
    title: e.name,
    facts: [e.locationArea, durationLabel(e), priceLabel(e)].filter(Boolean),
    pills: [{ text: isInquiryOnly(e) ? "Ask about dates" : groupLabel(e) }],
  };
}

export function eventShareCard(ev: PublicEvent): ShareCardSpec {
  return {
    photoSrc: ev.imageUrl ?? SITE_MEDIA.community.src,
    alt: `${ev.title}, ${fmt(ev.startAt, "EEEE, MMMM d")} in New York City`,
    eyebrow: "Community event",
    title: ev.title,
    facts: [fmt(ev.startAt, "EEE, MMM d"), fmtTimeRange(ev.startAt, ev.endAt), ev.venue].filter(Boolean),
    pills: [{ text: ev.status === "cancelled" ? "Cancelled" : ev.priceCents ? formatMoney(ev.priceCents) : "Free" }],
  };
}

/**
 * The `openGraph.images` entry for a card. The address carries a fingerprint of what is on the
 * card, because WhatsApp and iMessage keep a preview for as long as its address stays the same:
 * a new name, price or photo has to produce a new address to be seen.
 */
export function shareCardImage(path: string, spec: ShareCardSpec) {
  const version = createHash("sha256").update(JSON.stringify(spec)).digest("hex").slice(0, 10);
  return { url: `${path}?v=${version}`, width: SHARE_CARD.width, height: SHARE_CARD.height, type: SHARE_CARD.type, alt: spec.alt };
}

const MAX_PHOTO_BYTES = 20 * 1024 * 1024;

/** The card's photo as bytes. Null (and a logged reason) when it can't be had; the card is then drawn without one. */
async function loadPhoto(src: string | null, origin: string): Promise<Buffer | null> {
  if (!src) return null;
  try {
    if (src.startsWith(UPLOADS_PREFIX)) return (await findUploadedImage(src.slice(UPLOADS_PREFIX.length)))?.bytes ?? null;
    const inline = /^data:image\/[a-z+]+;base64,(.+)$/i.exec(src);
    if (inline) return Buffer.from(inline[1], "base64");
    const url = new URL(src, origin);
    if (url.origin !== origin) {
      // A photo address typed into the admin: only fetch it from the public internet.
      if (url.protocol !== "https:") return null;
      const { address } = await lookup(url.hostname);
      if (isPrivateIp(address)) return null;
    }
    const res = await fetch(url, { signal: AbortSignal.timeout(8000), redirect: url.origin === origin ? "follow" : "error" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const bytes = Buffer.from(await res.arrayBuffer());
    return bytes.byteLength <= MAX_PHOTO_BYTES ? bytes : null;
  } catch (err) {
    console.error(`[share-card] could not load ${src.slice(0, 80)}`, err);
    return null;
  }
}

export async function shareCardResponse(spec: ShareCardSpec, req: Request): Promise<Response> {
  const origin = new URL(req.url).origin;
  try {
    const { photoSrc, ...card } = spec;
    const jpeg = await renderShareCard({ ...card, photo: await loadPhoto(photoSrc, origin) });
    return new Response(new Uint8Array(jpeg), {
      headers: {
        "content-type": SHARE_CARD.type,
        "content-length": String(jpeg.byteLength),
        // The CDN keeps a card for a day and refreshes it in the background after that.
        "cache-control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
      },
    });
  } catch (err) {
    console.error("[share-card] render failed", err);
    // A link preview with the site-wide card beats one with no picture.
    return Response.redirect(new URL("/opengraph-image.jpg", origin), 302);
  }
}
