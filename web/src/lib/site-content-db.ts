import "server-only";
import { cache } from "react";
import { like } from "drizzle-orm";
import { cachedPublicQuery } from "@/lib/cache";
import { getDb } from "@/lib/db";
import { settings } from "@/lib/db/schema";
import {
  resolveBusinessContent,
  resolveFaqContent,
  resolveHomeContent,
  resolveHostContent,
  resolvePagesContent,
  resolvePoliciesContent,
  resolveWaiverContent,
  type AllSiteContent,
  type BusinessContent,
  type EditableFaqContent,
  type EditableWaiverContent,
  type HomeContent,
  type HostContent,
  type PagesContent,
  type PoliciesContent,
} from "./site-content";

/**
 * Published site content, read-only. Everything a guest sees or receives
 * (pages, emails, the waiver signing API) reads from here.
 *
 * Writing goes through `lib/cms/store.ts` only, so every change is validated
 * and lands in the version history.
 */
const PREFIX = "siteContent:";

export type SiteContentSection = "host" | "home" | "pages" | "business" | "faq" | "policies" | "waiver";

async function loadAllSiteContent(): Promise<AllSiteContent> {
  const db = await getDb();
  const rows = await db.select().from(settings).where(like(settings.key, `${PREFIX}%`));
  const map = new Map<string, unknown>();
  for (const r of rows) {
    map.set(r.key.slice(PREFIX.length), r.value);
  }
  return {
    host: resolveHostContent(map.get("host") as Partial<HostContent> | undefined),
    home: resolveHomeContent(map.get("home") as Partial<HomeContent> | undefined),
    pages: resolvePagesContent(map.get("pages") as Partial<PagesContent> | undefined),
    business: resolveBusinessContent(map.get("business") as Partial<BusinessContent> | undefined),
    faq: resolveFaqContent(map.get("faq") as Partial<EditableFaqContent> | undefined),
    policies: resolvePoliciesContent(map.get("policies") as Partial<PoliciesContent> | undefined),
    waiver: resolveWaiverContent(map.get("waiver") as Partial<EditableWaiverContent> | undefined),
  };
}

const getAllSiteContentCached = cachedPublicQuery(loadAllSiteContent, ["site-content:all"], {
  tags: ["siteContent"],
  revalidate: 300,
});

/** Fetches all published site content sections (tag-cached across requests, deduped per request). */
export const getAllSiteContent = cache(async (): Promise<AllSiteContent> => getAllSiteContentCached());

export async function getHostContent(): Promise<HostContent> {
  return (await getAllSiteContent()).host;
}

export async function getHomeContent(): Promise<HomeContent> {
  return (await getAllSiteContent()).home;
}

export async function getPagesContent(): Promise<PagesContent> {
  return (await getAllSiteContent()).pages;
}

export async function getBusinessContent(): Promise<BusinessContent> {
  return (await getAllSiteContent()).business;
}

export async function getFaqContent(): Promise<EditableFaqContent> {
  return (await getAllSiteContent()).faq;
}

export async function getPoliciesContent(): Promise<PoliciesContent> {
  return (await getAllSiteContent()).policies;
}

export async function getWaiverContent(): Promise<EditableWaiverContent> {
  return (await getAllSiteContent()).waiver;
}
