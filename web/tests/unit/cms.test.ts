/**
 * Website & legal editor: the pure parts (page definitions, change lists,
 * in-editor checks, publish validation) and the rules the default legal
 * wording has to keep to.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { checkDoc } from "@/lib/cms/check";
import { compactChanges, diffDoc, summarizeChanges } from "@/lib/cms/diff";
import { DOCS, docForRegion, getDoc, LEGACY_TAB_TO_DOC } from "@/lib/cms/docs";
import { getPath, isEqual, mergeScopes, moveItem, pickScopes, setPath } from "@/lib/cms/paths";
import type { Field } from "@/lib/cms/schema";
import { defaultFaqContent, defaultHomeContent, defaultHostContent, defaultPagesContent, defaultPoliciesContent, parsePolicyBlocks } from "@/lib/site-content";
import { defaultSection, sanitizeSection, SITE_CONTENT_SECTIONS, validateSection, withUniquePolicyIds } from "@/lib/site-content-validate";
import { WAIVER_COPY } from "@/lib/waiver";
import { parsePreviewValue } from "@/lib/cms/preview";

const doc = (id: string) => getDoc(id)!;

describe("paths", () => {
  it("reads and writes nested values without touching the original", () => {
    const a = { x: { y: [{ z: 1 }, { z: 2 }] }, keep: { k: 1 } };
    const b = setPath(a, "x.y.1.z", 9);
    expect(getPath(b, "x.y.1.z")).toBe(9);
    expect(a.x.y[1].z).toBe(2);
    expect(b.keep).toBe(a.keep);
    expect(setPath({}, "a.b.c", 1)).toEqual({ a: { b: { c: 1 } } });
    expect(getPath({ a: null }, "a.b")).toBeUndefined();
  });

  it("treats a missing key like an undefined one, but not null", () => {
    expect(isEqual({ a: 1, b: undefined }, { a: 1 })).toBe(true);
    expect(isEqual({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] })).toBe(true);
    expect(isEqual({ a: null }, {})).toBe(false);
    expect(isEqual([1, 2], [2, 1])).toBe(false);
  });

  it("scopes a section to the keys one editor page owns", () => {
    const live = defaultPagesContent();
    const edited = setPath(setPath(live, "groups.title", "G"), "contact.title", "C");
    const merged = mergeScopes(live, edited, ["groups"]);
    expect(merged.groups.title).toBe("G");
    expect(merged.contact.title).toBe(live.contact.title);
    expect(Object.keys(pickScopes(edited, ["groups"]))).toEqual(["groups"]);
    expect(mergeScopes(live, edited, [])).toBe(edited);
    expect(moveItem([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
    expect(moveItem([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
  });
});

describe("page definitions", () => {
  it("has unique ids and covers every stored section", () => {
    const ids = DOCS.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(DOCS.map((d) => d.section))).toEqual(new Set(SITE_CONTENT_SECTIONS));
    for (const target of Object.values(LEGACY_TAB_TO_DOC)) expect(getDoc(target)).toBeDefined();
  });

  it("points every field at something that exists in the launch content", () => {
    const optional = new Set(["secondaryPhoto", "unlistedCoHosts.production", "unlistedCoHosts.dj", "unlistedCoHosts.wellness"]);
    for (const d of DOCS) {
      const base = defaultSection(d.section);
      for (const g of d.groups) {
        for (const f of g.fields) {
          if (optional.has(f.path)) continue;
          expect(getPath(base, f.path), `${d.id} › ${g.id} › ${f.path}`).not.toBeUndefined();
          if (f.kind === "list") expect(Array.isArray(getPath(base, f.path)), `${d.id} › ${f.path} is a list`).toBe(true);
        }
        if (d.scopes.length) {
          for (const f of g.fields) expect(d.scopes, `${d.id} › ${f.path} is inside the page's scope`).toContain(f.path.split(".")[0]);
        }
      }
    }
  });

  it("launch content passes its own in-editor checks and publish validation", () => {
    for (const d of DOCS) expect(checkDoc(d, defaultSection(d.section)), d.id).toEqual([]);
    for (const s of SITE_CONTENT_SECTIONS) expect(validateSection(s, defaultSection(s)), s).toEqual(defaultSection(s));
  });

  it("marks every region it scrolls to on a public page", () => {
    const found = new Set<string>();
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = path.join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (p.endsWith(".tsx")) {
          for (const m of readFileSync(p, "utf8").matchAll(/(?:data-cms|cms)=(?:"([^"]+)"|\{`([^`$]+))/g)) found.add(m[1] ?? m[2]);
        }
      }
    };
    walk("src/app/(site)");
    walk("src/components/site");
    for (const d of DOCS) {
      for (const g of d.groups) if (g.region) expect([...found], `${d.id} › ${g.id}`).toContain(g.region);
    }
    expect([...found]).toContain("policies.section.");
    expect(docForRegion("policies.section.terms", "home")?.id).toBe("policies");
    expect(docForRegion("host.profile", "home")?.id).toBe("about");
    expect(docForRegion("home.hero", "home")).toBeUndefined();
  });
});

describe("what changed", () => {
  it("names a text change in plain words", () => {
    const before = defaultHomeContent();
    const after = { ...before, heroTitle: "Make music tonight" };
    const changes = diffDoc(doc("home"), before, after);
    expect(changes).toEqual([
      { groupId: "hero", group: "Top of the page", label: "Headline", kind: "text", before: "Music experiences", after: "Make music tonight" },
    ]);
    expect(summarizeChanges(changes)).toBe("Headline");
    expect(diffDoc(doc("home"), before, before)).toEqual([]);
  });

  it("only reports what the page owns", () => {
    const before = defaultPagesContent();
    const after = setPath(setPath(before, "groups.title", "G"), "contact.title", "C");
    expect(diffDoc(doc("groups"), before, after).map((c) => c.label)).toEqual(["Page title"]);
    expect(diffDoc(doc("contact"), before, after).map((c) => c.label)).toEqual(["Page title"]);
    expect(diffDoc(doc("reviews"), before, after)).toEqual([]);
  });

  it("follows list items by identity: edit, add, remove, reorder", () => {
    const before = defaultFaqContent();
    const [first, second, ...rest] = before.entries;
    const after = {
      ...before,
      entries: [second, { ...first, a: "Nope." }, ...rest.slice(1), { id: "new-1", category: "booking" as const, q: "Is there parking?", a: "Street parking only.", home: false }],
    };
    const labels = diffDoc(doc("faq"), before, after).map((c) => `${c.kind}:${c.label}`);
    expect(labels).toContain(`text:“${first.q}” › Answer`);
    expect(labels).toContain("added:New question: “Is there parking?”");
    expect(labels.some((l) => l.startsWith("removed:Removed question:"))).toBe(true);
    expect(labels).toContain("moved:Questions reordered");
    expect(labels.filter((l) => l.startsWith("text:"))).toHaveLength(1);
  });

  it("describes photo swaps, and keeps uploaded image data out of stored history", () => {
    const before = defaultHostContent();
    const upload = `data:image/jpeg;base64,${"A".repeat(5000)}`;
    const after = { ...before, photo: { ...before.photo, src: upload }, secondaryPhoto: null };
    const changes = diffDoc(doc("about"), before, after);
    expect(changes.find((c) => c.label === "Main photo")).toMatchObject({ kind: "photo", beforeSrc: before.photo.src, afterSrc: upload });
    expect(changes.find((c) => c.label === "Second photo (About page only)")?.kind).toBe("removed");
    const stored = compactChanges(changes);
    expect(JSON.stringify(stored)).not.toContain("data:image");
    expect(stored.find((c) => c.label === "Main photo")?.beforeSrc).toBe(before.photo.src);
    expect(compactChanges([{ groupId: "g", group: "G", label: "L", kind: "text", before: "x".repeat(2000), after: "y" }])[0].before!.length).toBeLessThanOrEqual(600);
  });

  it("labels waiver changes with their language", () => {
    const before = defaultSection("waiver");
    const after = setPath(before, "es.title", "Nuevo título");
    expect(diffDoc(doc("waiver"), before, after)).toMatchObject([{ group: "Español · Title & opening line", label: "Waiver title" }]);
  });
});

describe("in-editor checks", () => {
  it("flags empty required fields, bad links and bad emails next to the field", () => {
    const home = { ...defaultHomeContent(), heroTitle: "  " };
    expect(checkDoc(doc("home"), home)).toMatchObject([{ groupId: "hero", path: "heroTitle", message: "This can't be empty." }]);

    const brand = { ...defaultSection("business"), contactEmail: "nope", instagram: "instagram.com/x", extraLinks: [{ label: "", url: "ftp://x" }] };
    const paths = checkDoc(doc("brand"), brand).map((p) => p.path);
    expect(paths).toEqual(expect.arrayContaining(["contactEmail", "instagram", "extraLinks.0.label", "extraLinks.0.url"]));
  });

  it("enforces list minimums and length limits", () => {
    const policies = { ...defaultPoliciesContent(), sections: [] };
    expect(checkDoc(doc("policies"), policies).map((p) => p.message)).toContain("Keep at least 1 policy.");
    const long = { ...defaultHomeContent(), heroPrimaryCta: "x".repeat(61) };
    expect(checkDoc(doc("home"), long)[0].message).toMatch(/Too long: 61 of 60/);
  });
});

describe("publish validation", () => {
  it("rejects what the editor would have flagged, with a readable message", () => {
    expect(() => validateSection("home", { ...defaultHomeContent(), heroTitle: "" })).toThrow(/Hero headline is required/);
    expect(() => validateSection("business", { ...defaultSection("business"), contactEmail: "x" })).toThrow(/valid contact email/);
  });

  it("keeps each question's identity and its 'only when this experience is live' rule", () => {
    const faq = defaultFaqContent();
    const out = validateSection("faq", faq);
    expect(out.entries.map((e) => e.id)).toEqual(faq.entries.map((e) => e.id));
    expect(out.entries.filter((e) => e.requiresSlug).length).toBe(faq.entries.filter((e) => e.requiresSlug).length);
    expect(out.entries.filter((e) => e.requiresSlug).length).toBeGreaterThan(0);
  });

  it("gives policy sections unique, link-safe anchors", () => {
    expect(withUniquePolicyIds([{ title: "Terms" }, { title: "Terms" }, { id: "Privacy Policy!", title: "x" }]).map((s) => s.id)).toEqual(["terms", "terms-2", "privacy-policy"]);
  });

  it("never throws on a half-typed draft, and never keeps an unsafe photo", () => {
    const junk = { heroTitle: "", heroMainPhoto: { src: "javascript:alert(1)" }, giftChips: "nope" };
    const out = sanitizeSection("home", junk);
    expect(out.heroTitle).toBe(defaultHomeContent().heroTitle);
    expect(out.heroMainPhoto.src).toBe(defaultHomeContent().heroMainPhoto.src);
    expect(sanitizeSection("policies", null)).toEqual(defaultPoliciesContent());
  });
});

describe("preview addresses", () => {
  it("understands draft and history previews and nothing else", () => {
    expect(parsePreviewValue(null)).toBeNull();
    expect(parsePreviewValue("draft")).toEqual({ kind: "draft" });
    expect(parsePreviewValue("1")).toEqual({ kind: "draft" });
    expect(parsePreviewValue("v.gift-cards.0mjk3abcdabc123")).toEqual({ kind: "version", docId: "gift-cards", versionId: "0mjk3abcdabc123" });
    expect(parsePreviewValue("v.home.original")).toEqual({ kind: "version", docId: "home", versionId: "original" });
    expect(parsePreviewValue("v.../etc.x")).toEqual({ kind: "draft" });
  });
});

/**
 * The launch legal wording is a draft awaiting a lawyer. Until then it must not
 * over-promise: see the rules above defaultPoliciesContent() in site-content.ts.
 */
describe("default legal wording stays conservative", () => {
  const policies = defaultPoliciesContent();
  const policyText = [policies.lede, ...policies.sections.flatMap((s) => [s.title, s.body]), ...policies.cookiesTable.flatMap((r) => [r.technology, r.purpose, r.type])].join("\n");
  const waiverText = JSON.stringify([WAIVER_COPY.en.sections, WAIVER_COPY.en.recording, WAIVER_COPY.en.minor, WAIVER_COPY.es.sections, WAIVER_COPY.es.recording, WAIVER_COPY.es.minor]);

  it("makes no absolute promises", () => {
    for (const banned of [/\bnever\b/i, /\balways\b/i, /\b100\s?%/, /\bguarantee(?!d completely secure)/i, /\bfully (secure|compliant)\b/i, /\bcompl(y|ies|iant) with\b/i]) {
      expect(policyText, String(banned)).not.toMatch(banned);
    }
  });

  it("cites no statutes and names no provider the code doesn't use", () => {
    expect(policyText).not.toMatch(/§|\bGen\. Bus\.|\bCAN-SPAM\b|\bGDPR\b|\bCCPA\b|\bCOPPA\b/);
    expect(policyText).not.toMatch(/\bNeon\b|\bVercel\b|\bCal\.com\b|\bGoogle Calendar\b/);
  });

  it("takes owner-editable numbers from live data, not from typed text", () => {
    expect(policyText).toContain("{{rescheduleLimit}}");
    expect(policyText).not.toMatch(/ages? 1\d|\b(24|48|72) hours\b/i);
  });

  it("keeps the carve-outs that stop the liability and waiver clauses over-reaching", () => {
    expect(policyText).toMatch(/cannot be limited under New York law/);
    expect(policyText).toMatch(/gross negligence or intentional misconduct/);
    expect(waiverText).toMatch(/As far as the law allows/);
    expect(waiverText).toMatch(/En la medida en que la ley lo permita/);
  });

  it("still renders: every section parses and the footer's anchors exist", () => {
    const tokens = { legalName: "Raw Planet Media LLC", businessName: "Raw Planet", contactEmail: "a@b.co", city: "New York", rescheduleLimit: "twice" };
    for (const s of policies.sections) {
      const blocks = parsePolicyBlocks(s.body, tokens);
      expect(blocks.length, s.id).toBeGreaterThan(0);
      expect(JSON.stringify(blocks), s.id).not.toMatch(/\{\{(?!cookiesTable)/);
    }
    expect(policies.sections.map((s) => s.id)).toEqual(expect.arrayContaining(["privacy", "terms", "cookies", "accessibility"]));
    expect(parsePolicyBlocks("• one\n• two", {})).toEqual([{ kind: "ul", items: ["one", "two"] }]);
  });
});

/** Small guard so a new field kind can't be added without the diff and checks knowing about it. */
describe("field kinds", () => {
  it("are all handled", () => {
    const kinds = new Set<Field["kind"]>();
    const collect = (fields: Field[]) => {
      for (const f of fields) {
        kinds.add(f.kind);
        if (f.kind === "list") collect(f.fields);
      }
    };
    for (const d of DOCS) for (const g of d.groups) collect(g.fields);
    expect([...kinds].sort()).toEqual(["email", "lines", "list", "number", "paragraphs", "photo", "richtext", "select", "text", "textarea", "toggle", "url"]);
  });
});
