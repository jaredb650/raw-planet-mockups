/**
 * Turns "version A vs version B" into a short list of plain-language changes
 * ("Top of the page › Headline: old → new"). Used by the publish review, the
 * "Edited" markers in the editor and the version history. Pure.
 */
import type { Change, Doc, Field, Group, ListField } from "./schema";
import { getPath } from "./paths";

type Item = Record<string, unknown>;
type Photo = { src?: string; alt?: string; objectPosition?: string; mobileObjectPosition?: string } | null | undefined;

const str = (v: unknown): string => (typeof v === "string" ? v : v === null || v === undefined ? "" : String(v));

/** How a field's value reads to a person (empty string = nothing there). */
export function displayValue(field: Field, value: unknown): string {
  switch (field.kind) {
    case "paragraphs":
      return Array.isArray(value) ? value.map(str).filter(Boolean).join("\n\n") : "";
    case "lines":
      return Array.isArray(value) ? value.map(str).filter(Boolean).join(", ") : "";
    case "toggle":
      return value ? "On" : "Off";
    case "select":
      return field.options.find((o) => o.value === value)?.label ?? str(value);
    case "number":
      return value === undefined || value === null || value === "" ? "" : str(value);
    case "photo":
      return str((value as Photo)?.src);
    case "list":
      return Array.isArray(value) ? `${value.length} ${field.itemNoun}${value.length === 1 ? "" : "s"}` : "";
    default:
      return str(value).trim();
  }
}

function itemTitle(list: ListField, item: Item | undefined, idx: number): string {
  const t = str(item?.[list.titleField]).trim();
  return t ? (t.length > 60 ? `${t.slice(0, 57)}…` : t) : `${cap(list.itemNoun)} ${idx + 1}`;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function diffPhoto(group: Group, label: string, a: Photo, b: Photo, out: Change[]) {
  const base = { groupId: group.id, group: group.title };
  const aSrc = str(a?.src);
  const bSrc = str(b?.src);
  if (aSrc !== bSrc) {
    if (!aSrc) out.push({ ...base, label, kind: "added", afterSrc: bSrc, after: "Photo added" });
    else if (!bSrc) out.push({ ...base, label, kind: "removed", beforeSrc: aSrc, before: "Photo removed" });
    else out.push({ ...base, label, kind: "photo", beforeSrc: aSrc, afterSrc: bSrc });
    return;
  }
  if (!aSrc) return;
  if (str(a?.alt) !== str(b?.alt)) {
    out.push({ ...base, label: `${label}: description for screen readers`, kind: "text", before: str(a?.alt), after: str(b?.alt) });
  }
  if (str(a?.objectPosition) !== str(b?.objectPosition) || str(a?.mobileObjectPosition) !== str(b?.mobileObjectPosition)) {
    out.push({ ...base, label: `${label}: framing`, kind: "text", before: "Previous framing", after: "New framing", afterSrc: bSrc });
  }
}

function diffField(group: Group, field: Field, a: unknown, b: unknown, prefix: string, out: Change[]) {
  const label = prefix ? `${prefix} › ${field.label}` : field.label;
  const base = { groupId: group.id, group: group.title };
  if (field.kind === "photo") return diffPhoto(group, label, a as Photo, b as Photo, out);
  if (field.kind === "list") return diffList(group, field, a, b, prefix, out);
  const before = displayValue(field, a);
  const after = displayValue(field, b);
  if (before === after) return;
  // A switch that was never set reads the same as one that is off.
  if (field.kind === "toggle" && Boolean(a) === Boolean(b)) return;
  out.push({ ...base, label, kind: "text", before, after });
}

function diffList(group: Group, list: ListField, a: unknown, b: unknown, prefix: string, out: Change[]) {
  const before: Item[] = Array.isArray(a) ? (a as Item[]) : [];
  const after: Item[] = Array.isArray(b) ? (b as Item[]) : [];
  const base = { groupId: group.id, group: group.title };
  const head = prefix ? `${prefix} › ` : "";

  // Match items across versions by their id when they have one, else by position.
  const keyOf = (item: Item, idx: number, seen: Map<string, number>): string => {
    const raw = list.keyField ? str(item?.[list.keyField]).trim() : "";
    if (!raw) return `#${idx}`;
    const n = seen.get(raw) ?? 0;
    seen.set(raw, n + 1);
    return n ? `${raw}~${n}` : raw;
  };
  const seenA = new Map<string, number>();
  const seenB = new Map<string, number>();
  const keysA = before.map((it, i) => keyOf(it, i, seenA));
  const keysB = after.map((it, i) => keyOf(it, i, seenB));
  const idxA = new Map(keysA.map((k, i) => [k, i]));
  const idxB = new Map(keysB.map((k, i) => [k, i]));

  keysB.forEach((k, i) => {
    const title = itemTitle(list, after[i], i);
    const j = idxA.get(k);
    if (j === undefined) {
      const summaryField = list.fields.find((f) => f.path !== list.titleField && f.kind !== "photo" && f.kind !== "list");
      out.push({
        ...base,
        label: `${head}New ${list.itemNoun}: “${title}”`,
        kind: "added",
        after: summaryField ? displayValue(summaryField, getPath(after[i], summaryField.path)) : "",
      });
      return;
    }
    for (const sub of list.fields) {
      diffField(group, sub, getPath(before[j], sub.path), getPath(after[i], sub.path), `${head}“${title}”`, out);
    }
  });
  keysA.forEach((k, i) => {
    if (!idxB.has(k)) {
      out.push({ ...base, label: `${head}Removed ${list.itemNoun}: “${itemTitle(list, before[i], i)}”`, kind: "removed", before: "" });
    }
  });

  const commonA = keysA.filter((k) => idxB.has(k));
  const commonB = keysB.filter((k) => idxA.has(k));
  if (list.keyField && commonA.join("\u0000") !== commonB.join("\u0000")) {
    out.push({ ...base, label: `${head}${cap(list.itemNoun)}s reordered`, kind: "moved" });
  }
}

/** Every difference between two versions of the section, limited to what this doc edits. */
export function diffDoc(doc: Doc, before: unknown, after: unknown): Change[] {
  const out: Change[] = [];
  for (const group of doc.groups) {
    const variant = group.variant ? doc.variants?.find((v) => v.id === group.variant)?.label : undefined;
    const g = variant ? { ...group, title: `${variant} · ${group.title}` } : group;
    for (const field of group.fields) {
      diffField(g, field, getPath(before, field.path), getPath(after, field.path), "", out);
    }
  }
  return out;
}

/** "Headline, Main button and 2 more" for history rows and toasts. */
export function summarizeChanges(changes: Change[], max = 3): string {
  if (!changes.length) return "No visible changes";
  const labels = [...new Set(changes.map((c) => c.label))];
  const shown = labels.slice(0, max).join(", ");
  const rest = labels.length - max;
  return rest > 0 ? `${shown} and ${rest} more` : shown;
}

const clip = (s: string | undefined, n: number) => (s === undefined ? undefined : s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * Shrinks a change list for storage with a history entry: long text is clipped
 * and uploaded-photo data is dropped (the full version is stored separately).
 */
export function compactChanges(changes: Change[], maxItems = 60): Change[] {
  const keepSrc = (s?: string) => (s && !s.startsWith("data:") && s.length < 400 ? s : undefined);
  return changes.slice(0, maxItems).map((c) => {
    const out: Change = { groupId: c.groupId, group: c.group, label: c.label, kind: c.kind };
    const before = clip(c.before, 600);
    const after = clip(c.after, 600);
    if (before !== undefined) out.before = before;
    if (after !== undefined) out.after = after;
    const bs = keepSrc(c.beforeSrc);
    const as = keepSrc(c.afterSrc);
    if (bs) out.beforeSrc = bs;
    if (as) out.afterSrc = as;
    return out;
  });
}
