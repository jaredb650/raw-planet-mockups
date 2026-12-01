/**
 * POST /api/quote  { experience, start, duration, guests, addonIds?, promoCode?, giftCardCode? }
 * → { quote, promoError, giftCardError }
 *
 * Display-only: /api/checkout re-quotes on the server, so nothing here is trusted later.
 */
import type { NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { getExperienceBySlugOrId } from "@/lib/booking/availability";
import { INQUIRY_ONLY_MESSAGE, buildQuote } from "@/lib/booking/service";
import { getExperienceMeta } from "@/lib/experience-meta-db";
import { LIMITS, clientIp, domainErrorResponse, fieldErrors, jsonError, rateLimit, readJson, tooMany } from "../_lib/http";

const quoteSchema = z.object({
  experience: z.string().min(1).max(80),
  start: z.iso.datetime({ offset: true }),
  duration: z.coerce.number().int().min(15).max(24 * 60),
  guests: z.coerce.number().int().min(1).max(500),
  isPrivate: z.boolean().optional().default(false),
  addonIds: z.array(z.string().max(64)).max(20).optional().default([]),
  promoCode: z.string().trim().max(40).optional().nullable(),
  giftCardCode: z.string().trim().max(40).optional().nullable(),
});

export async function POST(req: NextRequest) {
  const ip = clientIp(req.headers);
  if (!rateLimit(`quote:${ip}`, LIMITS.quote)) return tooMany();
  const parsed = quoteSchema.safeParse(await readJson(req));
  if (!parsed.success) return jsonError(400, "Please check your booking details.", { fields: fieldErrors(parsed.error) });
  const q = parsed.data;
  if ((q.promoCode || q.giftCardCode) && !rateLimit(`quote-code:${ip}`, LIMITS.quoteCode)) return tooMany();
  try {
    const db = await getDb();
    const experience = await getExperienceBySlugOrId(db, q.experience);
    if (!experience || !experience.active) return jsonError(404, "That experience isn't available.");
    if ((await getExperienceMeta(experience.id, experience.slug)).inquiryOnly) return jsonError(409, INQUIRY_ONLY_MESSAGE);
    const { quote, giftCardError } = await buildQuote(db, {
      experienceId: experience.id,
      start: q.start,
      durationMinutes: q.duration,
      guests: q.guests,
      isPrivate: q.isPrivate,
      addonIds: q.addonIds,
      promoCode: q.promoCode || null,
      giftCardCode: q.giftCardCode || null,
    });
    return Response.json(
      {
        quote: {
          subtotalCents: quote.subtotalCents,
          addonsCents: quote.addonsCents,
          discountCents: quote.discountCents,
          giftCardCents: quote.giftCardCents,
          totalCents: quote.totalCents,
          isPrivate: quote.isPrivate,
          privateBuyoutApplied: quote.privateBuyoutApplied,
          lines: quote.lines,
        },
        promoError: q.promoCode ? quote.promoError : null,
        giftCardError,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    return domainErrorResponse(err);
  }
}
