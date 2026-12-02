"use server";

/**
 * Server actions for Admin → Website & legal. Every action re-checks the admin
 * session. Edits are autosaved as a draft (public site untouched); only
 * `publishAction` and `restoreVersionAction` change what visitors see, and
 * both add an entry to the version history.
 */
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { revalidatePublicCache } from "@/lib/cache";
import { errorMessage } from "@/lib/admin/action";
import { getDoc } from "@/lib/cms/docs";
import {
  clearLegalReview,
  discardDraft,
  getLegalStatus,
  getPublishedSection,
  listRevisions,
  markLegalReviewed,
  publishDoc,
  restoreDoc,
  saveDraft,
  type LegalStatus,
  type RevisionListItem,
} from "@/lib/cms/store";
import type { Doc } from "@/lib/cms/schema";

type Fail = { ok: false; message: string };

async function guard<T>(docId: string, fn: (doc: Doc) => Promise<T>): Promise<T | Fail> {
  await requireAdmin();
  const doc = getDoc(docId);
  if (!doc) return { ok: false, message: "That page doesn't exist." };
  try {
    return await fn(doc);
  } catch (err) {
    return { ok: false, message: errorMessage(err) };
  }
}

function parse(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    throw new Error("Could not read your changes. Please refresh the page and try again.");
  }
}

function refreshSite() {
  revalidatePublicCache("siteContent", "reviews");
  revalidatePath("/", "layout");
}

export async function saveDraftAction(docId: string, json: string): Promise<{ ok: true; hasDraft: boolean } | Fail> {
  return guard(docId, async (doc) => {
    const { hasDraft } = await saveDraft(doc, parse(json));
    return { ok: true as const, hasDraft };
  });
}

export async function discardDraftAction(docId: string): Promise<{ ok: true; published: unknown } | Fail> {
  return guard(docId, async (doc) => {
    await discardDraft(doc);
    return { ok: true as const, published: await getPublishedSection(doc.section) };
  });
}

export type PublishActionResult =
  | { ok: true; changed: boolean; message: string; published: unknown; legal: LegalStatus | null }
  | Fail;

export async function publishAction(docId: string, json: string, note: string): Promise<PublishActionResult> {
  return guard(docId, async (doc) => {
    const result = await publishDoc(doc, parse(json), note);
    if (result.changed) refreshSite();
    return {
      ok: true as const,
      changed: result.changed,
      message: result.changed ? "Published. Your website is updated." : result.summary,
      published: await getPublishedSection(doc.section),
      legal: doc.legal ? await getLegalStatus(doc.section) : null,
    };
  });
}

export async function restoreVersionAction(docId: string, versionId: string): Promise<PublishActionResult> {
  return guard(docId, async (doc) => {
    const result = await restoreDoc(doc, versionId);
    if (result.changed) refreshSite();
    return {
      ok: true as const,
      changed: result.changed,
      message: result.changed ? "Restored. Your website now shows that version." : "That version is already what's live.",
      published: await getPublishedSection(doc.section),
      legal: doc.legal ? await getLegalStatus(doc.section) : null,
    };
  });
}

export async function listHistoryAction(docId: string): Promise<{ ok: true; items: RevisionListItem[] } | Fail> {
  return guard(docId, async (doc) => ({ ok: true as const, items: await listRevisions(doc) }));
}

export async function markLegalReviewedAction(docId: string, reviewer: string): Promise<{ ok: true; legal: LegalStatus } | Fail> {
  return guard(docId, async (doc) => {
    if (!doc.legal) throw new Error("Only the legal pages have a review status.");
    const name = reviewer.trim();
    if (name.length < 2) throw new Error("Add the name of the lawyer or firm who reviewed it.");
    await markLegalReviewed(doc.section, name);
    revalidatePath("/admin/content", "layout");
    return { ok: true as const, legal: await getLegalStatus(doc.section) };
  });
}

export async function clearLegalReviewAction(docId: string): Promise<{ ok: true; legal: LegalStatus } | Fail> {
  return guard(docId, async (doc) => {
    await clearLegalReview(doc.section);
    revalidatePath("/admin/content", "layout");
    return { ok: true as const, legal: await getLegalStatus(doc.section) };
  });
}
