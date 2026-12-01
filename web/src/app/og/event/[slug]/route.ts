import { getPublicEvent } from "@/lib/queries/public";
import { eventShareCard, shareCardResponse } from "@/lib/share-cards";

export const maxDuration = 30;

/** GET /og/event/<slug> → the share card for a community event page (see lib/share-card.tsx). */
export async function GET(req: Request, ctx: RouteContext<"/og/event/[slug]">) {
  const { slug } = await ctx.params;
  const ev = await getPublicEvent(slug);
  if (!ev) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  return shareCardResponse(eventShareCard(ev), req);
}
