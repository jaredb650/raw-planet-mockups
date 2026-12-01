/**
 * Content getters for the public pages.
 *
 * Normally these are the published values. When the signed-in owner opens a
 * page through the editor's preview (URL carries `rp_preview`, which
 * `src/proxy.ts` turns into the `x-rp-preview` request header), they return
 * the owner's unpublished draft, or an older version picked from the history.
 *
 * Emails, cron jobs and API routes keep importing `site-content-db` directly,
 * so a draft can never reach a guest.
 */
import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { isAdmin } from "@/lib/auth";
import { getDoc } from "@/lib/cms/docs";
import { PREVIEW_HEADER, parsePreviewValue, type PreviewMode } from "@/lib/cms/preview";
import { getAllContentWithDrafts, resolveVersion } from "@/lib/cms/store";
import type { AllSiteContent } from "@/lib/site-content";
import * as live from "@/lib/site-content-db";
import { withUploadedImagePaths } from "@/lib/uploaded-images";


/** Null for every normal visitor. Only a signed-in admin request that came through the preview URL gets a mode. */
export const getPreviewMode = cache(async (): Promise<PreviewMode | null> => {
  const mode = parsePreviewValue((await headers()).get(PREVIEW_HEADER));
  if (!mode) return null;
  return (await isAdmin()) ? mode : null;
});

const loadPreview = cache(async (mode: PreviewMode): Promise<AllSiteContent> => {
  const { published, drafts } = await getAllContentWithDrafts();
  const merged = { ...published, ...drafts } as AllSiteContent;
  if (mode.kind === "version") {
    const doc = getDoc(mode.docId);
    const version = doc ? await resolveVersion(doc, mode.versionId) : null;
    if (doc && version) return { ...published, [doc.section]: version.data } as AllSiteContent;
    return published;
  }
  return merged;
});

/**
 * Visitors get uploaded photos as `/uploads/…` addresses instead of inline data (lib/uploaded-images.ts).
 * A preview keeps them inline: a draft photo is not published yet, so it has no public address.
 */
async function section<K extends keyof AllSiteContent>(key: K, fallback: () => Promise<AllSiteContent[K]>): Promise<AllSiteContent[K]> {
  const mode = await getPreviewMode();
  return mode ? (await loadPreview(mode))[key] : withUploadedImagePaths(await fallback());
}

export const getHostContent = () => section("host", live.getHostContent);
export const getHomeContent = () => section("home", live.getHomeContent);
export const getPagesContent = () => section("pages", live.getPagesContent);
export const getBusinessContent = () => section("business", live.getBusinessContent);
export const getFaqContent = () => section("faq", live.getFaqContent);
export const getPoliciesContent = () => section("policies", live.getPoliciesContent);
export const getWaiverContent = () => section("waiver", live.getWaiverContent);

export async function getAllSiteContent(): Promise<AllSiteContent> {
  const mode = await getPreviewMode();
  return mode ? loadPreview(mode) : withUploadedImagePaths(await live.getAllSiteContent());
}
