import { getExperienceRating } from "@/components/site/queries";
import { getActiveExperiences, getRatingSummary } from "@/lib/queries/public";
import { experienceShareCard, shareCardResponse } from "@/lib/share-cards";

export const maxDuration = 30;

/** Fewer reviews than this says little, so the card leaves the rating off. */
const MIN_REVIEWS = 3;

/** GET /og/experience/<slug> → the share card for an experience page (see lib/share-card.tsx). */
export async function GET(req: Request, ctx: RouteContext<"/og/experience/[slug]">) {
  const { slug } = await ctx.params;
  const e = (await getActiveExperiences()).find((x) => x.slug === slug);
  if (!e) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  const spec = experienceShareCard(e);
  // Same rule as the page: the Airbnb aggregate belongs to music production, the original listing.
  const airbnb = e.slug === "music-production";
  const rating = airbnb ? await getRatingSummary() : await getExperienceRating(e.id);
  if (rating && rating.count >= MIN_REVIEWS) {
    const score = Number.isInteger(rating.score) ? rating.score.toFixed(1) : String(rating.score);
    spec.pills = [{ text: `${score} · ${rating.count} ${airbnb ? "Airbnb reviews" : "reviews"}`, star: true }, ...(spec.pills ?? [])];
  }
  return shareCardResponse(spec, req);
}
