/**
 * Editor preview addressing, shared by the proxy (which stamps the request)
 * and the content getters (which read it). Pure.
 *
 * A public page opened with `?rp_preview=draft` by a signed-in admin shows the
 * unpublished draft; `?rp_preview=v.<docId>.<versionId>` shows an entry from
 * the version history (`original` = the built-in launch content).
 */
export const PREVIEW_PARAM = "rp_preview";
export const PREVIEW_HEADER = "x-rp-preview";

export type PreviewMode = { kind: "draft" } | { kind: "version"; docId: string; versionId: string };

export function parsePreviewValue(raw: string | null | undefined): PreviewMode | null {
  if (!raw) return null;
  const m = /^v\.([a-z-]{1,40})\.([0-9a-z]{1,40})$/.exec(raw);
  if (m) return { kind: "version", docId: m[1], versionId: m[2] };
  return { kind: "draft" };
}
