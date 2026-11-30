import "server-only";
import { eq, like } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { settings } from "@/lib/db/schema";
import { getSetting, setSetting } from "@/lib/automation/settings";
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

const PREFIX = "siteContent:";

export type SiteContentSection = "host" | "home" | "pages" | "business" | "faq" | "policies" | "waiver";

const keyFor = (section: SiteContentSection) => `${PREFIX}${section}`;

export async function getHostContent(): Promise<HostContent> {
  return resolveHostContent(await getSetting<Partial<HostContent>>(keyFor("host")));
}

export async function getHomeContent(): Promise<HomeContent> {
  return resolveHomeContent(await getSetting<Partial<HomeContent>>(keyFor("home")));
}

export async function getPagesContent(): Promise<PagesContent> {
  return resolvePagesContent(await getSetting<Partial<PagesContent>>(keyFor("pages")));
}

export async function getBusinessContent(): Promise<BusinessContent> {
  return resolveBusinessContent(await getSetting<Partial<BusinessContent>>(keyFor("business")));
}

export async function getFaqContent(): Promise<EditableFaqContent> {
  return resolveFaqContent(await getSetting<Partial<EditableFaqContent>>(keyFor("faq")));
}

export async function getPoliciesContent(): Promise<PoliciesContent> {
  return resolvePoliciesContent(await getSetting<Partial<PoliciesContent>>(keyFor("policies")));
}

export async function getWaiverContent(): Promise<EditableWaiverContent> {
  return resolveWaiverContent(await getSetting<Partial<EditableWaiverContent>>(keyFor("waiver")));
}

/** Fetches all site content sections in a single query. */
export async function getAllSiteContent(): Promise<AllSiteContent> {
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

export async function saveHostContent(data: HostContent): Promise<void> {
  await setSetting(keyFor("host"), data);
}

export async function saveHomeContent(data: HomeContent): Promise<void> {
  await setSetting(keyFor("home"), data);
}

export async function savePagesContent(data: PagesContent): Promise<void> {
  await setSetting(keyFor("pages"), data);
}

export async function saveBusinessContent(data: BusinessContent): Promise<void> {
  await setSetting(keyFor("business"), data);
}

export async function saveFaqContent(data: EditableFaqContent): Promise<void> {
  await setSetting(keyFor("faq"), data);
}

export async function savePoliciesContent(data: PoliciesContent): Promise<void> {
  await setSetting(keyFor("policies"), data);
}

export async function saveWaiverContent(data: EditableWaiverContent): Promise<void> {
  await setSetting(keyFor("waiver"), data);
}

/** Resets a single site content section back to the built-in defaults. */
export async function resetSiteContentSection(section: SiteContentSection): Promise<void> {
  const db = await getDb();
  await db.delete(settings).where(eq(settings.key, keyFor(section)));
}
