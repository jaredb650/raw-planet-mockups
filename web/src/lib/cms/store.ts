/**
 * Drafts, publishing and version history for Admin → Website & legal.
 *
 * Everything lives in the existing `settings` key/value table (no migration):
 *   siteContent:<section>              what the public site shows (unchanged)
 *   siteContentDraft:<section>         the owner's unpublished edits, autosaved
 *   siteContentRev:<section>:<id>      one row per publish/restore: { meta, data }
 *   siteContentReview:<section>        when a lawyer last reviewed the legal text
 *
 * The public site only ever reads `siteContent:*`; a draft cannot leak into
 * emails, the signing API or anything a guest sees.
 */
import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, desc, eq, inArray, like, or, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { settings } from "@/lib/db/schema";
import { getSetting, setSetting } from "@/lib/automation/settings";
import { externalizeInlineImages } from "@/lib/r2";
import { bumpWaiverVersion, waiverSnapshotFromContent, type AllSiteContent, type EditableWaiverContent, type PoliciesContent } from "@/lib/site-content";
import {
  SITE_CONTENT_SECTIONS,
  defaultSection,
  sanitizeSection,
  validateSection,
  type SiteContentSection,
} from "@/lib/site-content-validate";
import { fmt } from "@/lib/time";
import { DOCS, getDoc } from "./docs";
import { compactChanges, diffDoc, summarizeChanges } from "./diff";
import { isEqual, mergeScopes } from "./paths";
import type { Change, Doc } from "./schema";

const LIVE = "siteContent:";
const DRAFT = "siteContentDraft:";
const REV = "siteContentRev:";
const REVIEW = "siteContentReview:";

/** Per-section history limits: plenty of undo without letting uploaded photos bloat the database. */
const MAX_REVISIONS = 60;
const MIN_REVISIONS = 8;
const MAX_HISTORY_BYTES = 16_000_000;

type Content = AllSiteContent[SiteContentSection];

export type RevisionKind = "publish" | "restore" | "baseline";

export type RevisionMeta = {
  id: string;
  section: SiteContentSection;
  /** Editor page that made the change ("*" for the automatic first snapshot). */
  docId: string;
  at: string;
  kind: RevisionKind;
  summary: string;
  changes: Change[];
  note?: string;
  /** ISO time of the version that was brought back (restores only). */
  restoredFromAt?: string;
  bytes: number;
};

export type RevisionListItem = RevisionMeta & {
  /** "Mon, Nov 30, 2026 at 3:12 PM" in the studio's time zone. */
  when: string;
  isLive: boolean;
};

/* ------------------------------------------------------------------ */
/* Reading                                                             */
/* ------------------------------------------------------------------ */

export async function getPublishedSection<S extends SiteContentSection>(section: S): Promise<AllSiteContent[S]> {
  return sanitizeSection(section, await getSetting<unknown>(`${LIVE}${section}`));
}

export async function getDraftSection<S extends SiteContentSection>(section: S): Promise<AllSiteContent[S] | null> {
  const raw = await getSetting<unknown>(`${DRAFT}${section}`);
  return raw === undefined ? null : sanitizeSection(section, raw);
}

/** Published content with any unpublished drafts laid on top (what the owner's preview shows). */
export async function getAllContentWithDrafts(): Promise<{ published: AllSiteContent; drafts: Partial<AllSiteContent> }> {
  const db = await getDb();
  const rows = await db
    .select()
    .from(settings)
    .where(or(like(settings.key, `${LIVE}%`), like(settings.key, `${DRAFT}%`)));
  const live = new Map<string, unknown>();
  const draft = new Map<string, unknown>();
  for (const r of rows) {
    if (r.key.startsWith(DRAFT)) draft.set(r.key.slice(DRAFT.length), r.value);
    else if (r.key.startsWith(LIVE)) live.set(r.key.slice(LIVE.length), r.value);
  }
  const published = {} as Record<SiteContentSection, Content>;
  const drafts = {} as Record<SiteContentSection, Content>;
  for (const s of SITE_CONTENT_SECTIONS) {
    published[s] = sanitizeSection(s, live.get(s));
    if (draft.has(s)) drafts[s] = sanitizeSection(s, draft.get(s));
  }
  return { published: published as AllSiteContent, drafts: drafts as Partial<AllSiteContent> };
}

/* ------------------------------------------------------------------ */
/* Drafts                                                              */
/* ------------------------------------------------------------------ */

async function deleteKey(key: string) {
  const db = await getDb();
  await db.delete(settings).where(eq(settings.key, key));
}

async function writeDraft(section: SiteContentSection, draft: Content, published: Content): Promise<boolean> {
  const cleanDraft = await externalizeInlineImages(draft);
  if (isEqual(cleanDraft, published)) {
    await deleteKey(`${DRAFT}${section}`);
    return false;
  }
  await setSetting(`${DRAFT}${section}`, cleanDraft);
  return true;
}

/** Autosave: keeps this page's edits as a draft. Nothing on the public site changes. */
export async function saveDraft(doc: Doc, value: unknown): Promise<{ hasDraft: boolean }> {
  const published = await getPublishedSection(doc.section);
  const current = (await getDraftSection(doc.section)) ?? published;
  const next = sanitizeSection(doc.section, mergeScopes(current, value as Content, doc.scopes));
  return { hasDraft: await writeDraft(doc.section, next, published) };
}

/** Throws away this page's unpublished edits (other pages sharing the section keep theirs). */
export async function discardDraft(doc: Doc): Promise<void> {
  const published = await getPublishedSection(doc.section);
  const draft = await getDraftSection(doc.section);
  if (!draft) return;
  await writeDraft(doc.section, mergeScopes(draft, published, doc.scopes), published);
}

/* ------------------------------------------------------------------ */
/* History                                                             */
/* ------------------------------------------------------------------ */

/** Sorts by time as plain text, so "newest first" is a simple key ordering. */
function newRevisionId(now = Date.now()): string {
  return `${now.toString(36).padStart(9, "0")}${randomBytes(3).toString("hex")}`;
}

const VALID_REV_ID = /^[0-9a-z]{9}[0-9a-f]{6}$/;

async function insertRevision(meta: Omit<RevisionMeta, "bytes">, data: Content): Promise<RevisionMeta> {
  const full: RevisionMeta = { ...meta, bytes: JSON.stringify(data).length };
  await setSetting(`${REV}${meta.section}:${meta.id}`, { meta: full, data });
  return full;
}

async function listMetas(section?: SiteContentSection, limit = 200): Promise<RevisionMeta[]> {
  const db = await getDb();
  const rows = await db
    .select({ key: settings.key, meta: sql<RevisionMeta>`${settings.value} -> 'meta'` })
    .from(settings)
    .where(like(settings.key, section ? `${REV}${section}:%` : `${REV}%`))
    .orderBy(desc(settings.key))
    .limit(limit);
  return rows
    .map((r) => (typeof r.meta === "string" ? (JSON.parse(r.meta) as RevisionMeta) : r.meta))
    .filter((m): m is RevisionMeta => Boolean(m && typeof m === "object" && m.id))
    .sort((a, b) => (a.id < b.id ? 1 : -1));
}

async function prune(section: SiteContentSection) {
  const metas = await listMetas(section, 500);
  let bytes = 0;
  const drop: string[] = [];
  metas.forEach((m, i) => {
    bytes += m.bytes || 0;
    if (i < MIN_REVISIONS) return;
    if (i >= MAX_REVISIONS || bytes > MAX_HISTORY_BYTES) drop.push(`${REV}${section}:${m.id}`);
  });
  if (!drop.length) return;
  const db = await getDb();
  await db.delete(settings).where(and(like(settings.key, `${REV}${section}:%`), inArray(settings.key, drop)));
}

const whenLabel = (iso: string) => fmt(iso, "EEE, MMM d, yyyy 'at' h:mm a");

/** Versions of one editor page, newest first. */
export async function listRevisions(doc: Doc): Promise<RevisionListItem[]> {
  const metas = (await listMetas(doc.section)).filter((m) => m.docId === doc.id || m.kind === "baseline");
  return metas.map((m, i) => ({ ...m, when: whenLabel(m.at), isLive: i === 0 }));
}

export async function getRevision(section: SiteContentSection, id: string): Promise<{ meta: RevisionMeta; data: Content } | null> {
  if (!VALID_REV_ID.test(id)) return null;
  const row = await getSetting<{ meta: RevisionMeta; data: unknown }>(`${REV}${section}:${id}`);
  if (!row?.meta) return null;
  return { meta: row.meta, data: sanitizeSection(section, row.data) };
}

/** Latest activity across every page, for the hub's "Recent changes" list. */
export async function listRecentActivity(limit = 12): Promise<(RevisionListItem & { docTitle: string })[]> {
  const metas = (await listMetas(undefined, 80)).filter((m) => m.kind !== "baseline");
  return metas.slice(0, limit).map((m) => ({
    ...m,
    when: whenLabel(m.at),
    isLive: false,
    docTitle: getDoc(m.docId)?.title ?? "Website",
  }));
}

/* ------------------------------------------------------------------ */
/* Publishing                                                          */
/* ------------------------------------------------------------------ */

const todayLabel = () => fmt(new Date(), "MMMM d, yyyy");

/**
 * Rules that ride along with a publish:
 *  - waiver wording changed → new version tag, so signatures always point at the exact text signed;
 *  - policy wording changed → "Last updated" moves to today.
 */
function applyPublishRules<S extends SiteContentSection>(section: S, before: AllSiteContent[S], next: AllSiteContent[S]): AllSiteContent[S] {
  if (section === "waiver") {
    const a = before as EditableWaiverContent;
    const b = next as EditableWaiverContent;
    const changed = (["en", "es"] as const).some((l) => waiverSnapshotFromContent(a, l) !== waiverSnapshotFromContent(b, l));
    return { ...b, version: changed ? bumpWaiverVersion(a.version) : a.version } as AllSiteContent[S];
  }
  if (section === "policies") {
    const a = before as PoliciesContent;
    const b = next as PoliciesContent;
    const changed = !isEqual(a.sections, b.sections) || !isEqual(a.cookiesTable, b.cookiesTable);
    return { ...b, lastUpdated: changed ? todayLabel() : a.lastUpdated } as AllSiteContent[S];
  }
  return next;
}

export type PublishResult = { changed: boolean; revision?: RevisionMeta; summary: string };

async function commit(
  doc: Doc,
  published: Content,
  next: Content,
  extra: { kind: RevisionKind; note?: string; restoredFromAt?: string },
): Promise<PublishResult> {
  const section = doc.section;
  const externalizedNext = await externalizeInlineImages(next);
  const final = applyPublishRules(section, published, externalizedNext);
  const changes = diffDoc(doc, published, final);

  // Clear this page's part of the draft either way: what the owner sees is now what is live.
  const draft = await getDraftSection(section);
  const settleDraft = async (live: Content) => {
    if (draft) await writeDraft(section, mergeScopes(draft, live, doc.scopes), live);
  };

  if (isEqual(published, final)) {
    await settleDraft(published);
    return { changed: false, summary: "Nothing to publish: this already matches what's live." };
  }

  // First change ever for this section: keep a copy of what was live so there is always something to go back to.
  const existing = await listMetas(section, 1);
  const now = Date.now();
  if (!existing.length && !isEqual(published, defaultSection(section))) {
    await insertRevision(
      { id: newRevisionId(now - 1000), section, docId: "*", at: new Date(now - 1000).toISOString(), kind: "baseline", summary: "The website as it was before your first change here", changes: [] },
      published,
    );
  }

  await setSetting(`${LIVE}${section}`, final);
  const revision = await insertRevision(
    {
      id: newRevisionId(now),
      section,
      docId: doc.id,
      at: new Date(now).toISOString(),
      kind: extra.kind,
      summary: summarizeChanges(changes),
      changes: compactChanges(changes),
      ...(extra.note ? { note: extra.note.slice(0, 300) } : {}),
      ...(extra.restoredFromAt ? { restoredFromAt: extra.restoredFromAt } : {}),
    },
    final,
  );
  await settleDraft(final);
  await prune(section);
  return { changed: true, revision, summary: revision.summary };
}

/** Validates this page's edits and puts them live. Throws a readable error if something is missing. */
export async function publishDoc(doc: Doc, value: unknown, note?: string): Promise<PublishResult> {
  const published = await getPublishedSection(doc.section);
  const candidate = mergeScopes(published, value as Content, doc.scopes);
  const next = validateSection(doc.section, candidate);
  return commit(doc, published, next, { kind: "publish", note: note?.trim() || undefined });
}

/** Content of an earlier version (or the built-in original) for this page, on top of what's live elsewhere. */
export async function resolveVersion(doc: Doc, versionId: string): Promise<{ data: Content; at?: string } | null> {
  const published = await getPublishedSection(doc.section);
  if (versionId === "original") {
    return { data: mergeScopes(published, defaultSection(doc.section), doc.scopes) };
  }
  const rev = await getRevision(doc.section, versionId);
  if (!rev) return null;
  return { data: mergeScopes(published, rev.data, doc.scopes), at: rev.meta.at };
}

/** Brings an earlier version back as a new entry in the history (nothing is ever overwritten). */
export async function restoreDoc(doc: Doc, versionId: string): Promise<PublishResult> {
  const published = await getPublishedSection(doc.section);
  const version = await resolveVersion(doc, versionId);
  if (!version) throw new Error("That version is no longer available.");
  return commit(doc, published, sanitizeSection(doc.section, version.data), {
    kind: "restore",
    restoredFromAt: version.at,
    note: versionId === "original" ? "Back to the original launch version" : undefined,
  });
}

/* ------------------------------------------------------------------ */
/* Lawyer review tracker (admin-only; never shown publicly)            */
/* ------------------------------------------------------------------ */

export type LegalReview = { reviewedAt: string; reviewer: string; fingerprint: string };
export type LegalStatus =
  | { state: "none" }
  | { state: "current" | "stale"; reviewer: string; when: string };

function legalFingerprint(section: SiteContentSection, content: Content): string {
  const relevant =
    section === "policies"
      ? { sections: (content as PoliciesContent).sections, cookies: (content as PoliciesContent).cookiesTable }
      : section === "waiver"
        ? { en: (content as EditableWaiverContent).en, es: (content as EditableWaiverContent).es }
        : content;
  return createHash("sha256").update(JSON.stringify(relevant)).digest("hex").slice(0, 32);
}

export async function getLegalStatus(section: SiteContentSection): Promise<LegalStatus> {
  const [review, published] = await Promise.all([getSetting<LegalReview>(`${REVIEW}${section}`), getPublishedSection(section)]);
  if (!review?.reviewedAt) return { state: "none" };
  const same = review.fingerprint === legalFingerprint(section, published);
  return { state: same ? "current" : "stale", reviewer: review.reviewer, when: fmt(review.reviewedAt, "MMM d, yyyy") };
}

export async function markLegalReviewed(section: SiteContentSection, reviewer: string): Promise<void> {
  const published = await getPublishedSection(section);
  const review: LegalReview = {
    reviewedAt: new Date().toISOString(),
    reviewer: reviewer.trim().slice(0, 120),
    fingerprint: legalFingerprint(section, published),
  };
  await setSetting(`${REVIEW}${section}`, review);
}

export async function clearLegalReview(section: SiteContentSection): Promise<void> {
  await deleteKey(`${REVIEW}${section}`);
}

/* ------------------------------------------------------------------ */
/* Hub overview                                                        */
/* ------------------------------------------------------------------ */

export type DocOverview = {
  id: string;
  draftChanges: number;
  /** "Nov 30, 2026" of the last publish from this page, if any. */
  lastPublished?: string;
};

export async function getOverview(): Promise<DocOverview[]> {
  const [{ published, drafts }, metas] = await Promise.all([getAllContentWithDrafts(), listMetas(undefined, 400)]);
  return DOCS.map((doc) => {
    const draft = drafts[doc.section];
    const last = metas.find((m) => m.docId === doc.id);
    return {
      id: doc.id,
      draftChanges: draft ? diffDoc(doc, published[doc.section], draft).length : 0,
      ...(last ? { lastPublished: fmt(last.at, "MMM d, yyyy") } : {}),
    };
  });
}
