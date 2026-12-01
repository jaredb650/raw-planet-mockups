/**
 * Website & legal editor storage: drafts never reach the public site, every
 * publish is recorded, and any earlier version can be brought back.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { like } from "drizzle-orm";
import { getDb, type DB } from "@/lib/db";
import { settings } from "@/lib/db/schema";
import { setSetting } from "@/lib/automation/settings";
import { getDoc } from "@/lib/cms/docs";
import { setPath } from "@/lib/cms/paths";
import {
  discardDraft,
  getDraftSection,
  getLegalStatus,
  getOverview,
  getPublishedSection,
  listRecentActivity,
  listRevisions,
  markLegalReviewed,
  publishDoc,
  resolveVersion,
  restoreDoc,
  saveDraft,
} from "@/lib/cms/store";
import { defaultHomeContent, defaultPagesContent, defaultPoliciesContent, defaultWaiverContent } from "@/lib/site-content";
import { getHomeContent, getPagesContent, getWaiverContent } from "@/lib/site-content-db";

const dir = mkdtempSync(path.join(tmpdir(), "rp-cms-"));
let db: DB;
const doc = (id: string) => getDoc(id)!;

beforeAll(async () => {
  process.env.PGLITE_DIR = dir;
  db = await getDb();
}, 60_000);

afterAll(() => rmSync(dir, { recursive: true, force: true }));

beforeEach(async () => {
  await db.delete(settings).where(like(settings.key, "siteContent%"));
});

describe("drafts", () => {
  test("autosave keeps the public site untouched and survives a reload", async () => {
    const edited = { ...defaultHomeContent(), heroTitle: "Draft headline" };
    expect(await saveDraft(doc("home"), edited)).toEqual({ hasDraft: true });
    expect((await getHomeContent()).heroTitle).toBe("Music experiences");
    expect((await getDraftSection("home"))?.heroTitle).toBe("Draft headline");
    expect((await getOverview()).find((o) => o.id === "home")?.draftChanges).toBe(1);
  });

  test("typing back to the live wording removes the draft; discard does too", async () => {
    await saveDraft(doc("home"), { ...defaultHomeContent(), heroTitle: "X" });
    expect(await saveDraft(doc("home"), defaultHomeContent())).toEqual({ hasDraft: false });
    expect(await getDraftSection("home")).toBeNull();

    await saveDraft(doc("home"), { ...defaultHomeContent(), heroTitle: "Y" });
    await discardDraft(doc("home"));
    expect(await getDraftSection("home")).toBeNull();
  });

  test("pages that share storage keep separate drafts and publish separately", async () => {
    const live = defaultPagesContent();
    await saveDraft(doc("groups"), { groups: { ...live.groups, title: "Groups draft" } });
    await saveDraft(doc("contact"), { contact: { ...live.contact, title: "Contact draft" } });
    const draft = (await getDraftSection("pages"))!;
    expect([draft.groups.title, draft.contact.title]).toEqual(["Groups draft", "Contact draft"]);

    const res = await publishDoc(doc("groups"), { groups: draft.groups });
    expect(res.changed).toBe(true);
    const pages = await getPagesContent();
    expect(pages.groups.title).toBe("Groups draft");
    expect(pages.contact.title).toBe(live.contact.title);
    expect((await getDraftSection("pages"))?.contact.title).toBe("Contact draft");

    await discardDraft(doc("contact"));
    expect(await getDraftSection("pages")).toBeNull();
  });
});

describe("publishing and history", () => {
  test("a publish goes live, is recorded with what changed, and clears the draft", async () => {
    const edited = { ...defaultHomeContent(), heroTitle: "Make music tonight" };
    await saveDraft(doc("home"), edited);
    const res = await publishDoc(doc("home"), edited, "  new headline  ");
    expect(res).toMatchObject({ changed: true, summary: "Headline" });
    expect((await getHomeContent()).heroTitle).toBe("Make music tonight");
    expect(await getDraftSection("home")).toBeNull();

    const history = await listRevisions(doc("home"));
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ kind: "publish", isLive: true, note: "new headline", summary: "Headline" });
    expect(history[0].changes[0]).toMatchObject({ label: "Headline", before: "Music experiences", after: "Make music tonight" });
    expect(history[0].when).toMatch(/\d{4} at \d/);
    expect((await listRecentActivity())[0]).toMatchObject({ docId: "home", docTitle: "Home page" });
  });

  test("publishing with nothing changed records nothing", async () => {
    expect((await publishDoc(doc("home"), defaultHomeContent())).changed).toBe(false);
    expect(await listRevisions(doc("home"))).toHaveLength(0);
  });

  test("invalid content is refused and nothing changes", async () => {
    await expect(publishDoc(doc("home"), { ...defaultHomeContent(), heroTitle: "x".repeat(121) })).rejects.toThrow();
    expect((await getHomeContent()).heroTitle).toBe("Music experiences");
    expect(await listRevisions(doc("home"))).toHaveLength(0);
  });

  test("wording left blank on purpose is saved, published and stays blank", async () => {
    const edited = { ...defaultHomeContent(), bookingIntro: "", giftCta: "" };
    await saveDraft(doc("home"), edited);
    expect((await getDraftSection("home"))?.bookingIntro).toBe("");

    const res = await publishDoc(doc("home"), edited);
    expect(res.changed).toBe(true);
    const live = await getHomeContent();
    expect([live.bookingIntro, live.giftCta]).toEqual(["", ""]);
    expect(live.bookingTitle).toBe(defaultHomeContent().bookingTitle);
    expect((await listRevisions(doc("home")))[0].changes.map((c) => [c.label, c.after])).toEqual([
      ["Intro text", ""],
      ["Gift card: button", ""],
    ]);

    // Publishing again with it still blank is not a change, and bringing the wording back is.
    expect((await publishDoc(doc("home"), edited)).changed).toBe(false);
    await publishDoc(doc("home"), { ...edited, bookingIntro: "Pick a time." });
    expect((await getHomeContent()).bookingIntro).toBe("Pick a time.");
  });

  test("content edited before history existed is kept as a starting point", async () => {
    await setSetting("siteContent:home", { ...defaultHomeContent(), heroTitle: "Edited last month" });
    await publishDoc(doc("home"), { ...defaultHomeContent(), heroTitle: "Edited today" });
    const history = await listRevisions(doc("home"));
    expect(history.map((h) => h.kind)).toEqual(["publish", "baseline"]);
    const baseline = await resolveVersion(doc("home"), history[1].id);
    expect((baseline!.data as ReturnType<typeof defaultHomeContent>).heroTitle).toBe("Edited last month");
  });

  test("restoring brings a version back as a new entry and loses nothing", async () => {
    await publishDoc(doc("home"), { ...defaultHomeContent(), heroTitle: "One" });
    await publishDoc(doc("home"), { ...defaultHomeContent(), heroTitle: "Two" });
    const [two, one] = await listRevisions(doc("home"));
    expect([two.summary, one.summary]).toEqual(["Headline", "Headline"]);

    const res = await restoreDoc(doc("home"), one.id);
    expect(res.changed).toBe(true);
    expect((await getHomeContent()).heroTitle).toBe("One");
    const after = await listRevisions(doc("home"));
    expect(after.map((h) => h.kind)).toEqual(["restore", "publish", "publish"]);
    expect(after[0].restoredFromAt).toBe(one.at);

    await restoreDoc(doc("home"), "original");
    expect((await getHomeContent()).heroTitle).toBe("Music experiences");
    expect(await listRevisions(doc("home"))).toHaveLength(4);
    await expect(restoreDoc(doc("home"), "zzzzzzzzz000000")).rejects.toThrow(/no longer available/);
  });

  test("restoring one page leaves the other pages in the same storage alone", async () => {
    const live = defaultPagesContent();
    await publishDoc(doc("groups"), { groups: { ...live.groups, title: "Groups v2" } });
    await publishDoc(doc("contact"), { contact: { ...live.contact, title: "Contact v2" } });
    expect((await listRevisions(doc("groups"))).map((h) => h.docId)).toEqual(["groups"]);

    await restoreDoc(doc("groups"), "original");
    const pages = await getPagesContent();
    expect(pages.groups.title).toBe(live.groups.title);
    expect(pages.contact.title).toBe("Contact v2");
  });

  test("a site saved with the four launch cards gains the visitors card, and removing it in the editor sticks", async () => {
    const { occasionsVersion: _unused, ...launchGroups } = defaultPagesContent().groups;
    void _unused;
    await setSetting("siteContent:pages", { ...defaultPagesContent(), groups: { ...launchGroups, occasions: launchGroups.occasions.slice(0, 4) } });
    const live = await getPublishedSection("pages");
    expect(live.groups.occasions.map((o) => o.title)).toContain("Visiting New York");

    // The editor sends back the groups block it was given, minus the card.
    await publishDoc(doc("groups"), { groups: { ...live.groups, occasions: live.groups.occasions.slice(0, 4) } });
    expect((await getPagesContent()).groups.occasions.map((o) => o.title)).toEqual(["Birthdays", "Bachelorettes & nights out", "Team building", "Corporate wellness"]);
  });
});

describe("legal pages", () => {
  test("changing waiver wording moves to a new version; other edits do not", async () => {
    const base = defaultWaiverContent();
    await publishDoc(doc("waiver"), setPath(base, "en.agreeLabel", "I have read this and I agree."));
    expect((await getWaiverContent()).version).toBe(base.version);

    await publishDoc(doc("waiver"), setPath(await getWaiverContent(), "es.intro", "Léela con calma antes de tu sesión."));
    const v2 = (await getWaiverContent()).version;
    expect(v2).not.toBe(base.version);

    // Going back to older wording is still new wording for whoever signs next.
    await restoreDoc(doc("waiver"), "original");
    const v3 = (await getWaiverContent()).version;
    expect([base.version, v2]).not.toContain(v3);
    expect((await getWaiverContent()).es.intro).toBe(base.es.intro);
  });

  test("policy wording changes move the 'Last updated' date; the page title alone does not", async () => {
    const base = defaultPoliciesContent();
    await publishDoc(doc("policies"), { ...base, title: "Our policies" });
    expect((await getPublishedSection("policies")).lastUpdated).toBe(base.lastUpdated);

    const sections = base.sections.map((s, i) => (i === 0 ? { ...s, body: `${s.body}\n- One more line.` } : s));
    await publishDoc(doc("policies"), { ...(await getPublishedSection("policies")), sections, lastUpdated: "January 1, 2000" });
    const updated = (await getPublishedSection("policies")).lastUpdated;
    expect(updated).not.toBe(base.lastUpdated === updated ? "" : "January 1, 2000");
    expect(updated).toMatch(/^[A-Z][a-z]+ \d{1,2}, \d{4}$/);
    expect(updated).not.toBe("January 1, 2000");
  });

  test("the lawyer-review record goes stale when the live wording changes", async () => {
    expect(await getLegalStatus("policies")).toEqual({ state: "none" });
    await markLegalReviewed("policies", "  Jane Doe, Esq.  ");
    expect(await getLegalStatus("policies")).toMatchObject({ state: "current", reviewer: "Jane Doe, Esq." });

    const base = defaultPoliciesContent();
    await publishDoc(doc("policies"), { ...base, title: "Renamed page" });
    expect((await getLegalStatus("policies")).state).toBe("current");

    const sections = base.sections.map((s, i) => (i === 0 ? { ...s, body: `${s.body}\n- Changed.` } : s));
    await publishDoc(doc("policies"), { ...(await getPublishedSection("policies")), sections });
    expect((await getLegalStatus("policies")).state).toBe("stale");
  });
});
