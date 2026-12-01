/**
 * Friendly checks run in the editor as the owner types, so problems show up
 * next to the field instead of as a server error on publish. The server still
 * re-validates everything (site-content-validate.ts). Pure.
 *
 * Two strengths: a `Problem` blocks publishing (a must-have is missing or
 * malformed); a `BlankNote` only tells the owner that wording they may leave
 * empty is empty, so the page will not show it.
 */
import { displayValue } from "./diff";
import type { Doc, Field } from "./schema";
import { getPath } from "./paths";

export type Problem = {
  groupId: string;
  /** Full dot path of the field inside the section. */
  path: string;
  label: string;
  message: string;
};

const URL_RE = /^https?:\/\/\S+$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

function checkField(groupId: string, field: Field, value: unknown, path: string, labelPrefix: string, out: Problem[]) {
  const label = labelPrefix ? `${labelPrefix} › ${field.label}` : field.label;
  const add = (message: string) => out.push({ groupId, path, label, message });

  switch (field.kind) {
    case "text":
    case "textarea":
    case "richtext": {
      const s = text(value);
      if (field.required && !s) add("This can't be empty.");
      else if (field.maxLength && s.length > field.maxLength) add(`Too long: ${s.length} of ${field.maxLength} characters.`);
      return;
    }
    case "paragraphs":
    case "lines": {
      const items = Array.isArray(value) ? value.map(text).filter(Boolean) : [];
      if (field.required && !items.length) add("This can't be empty.");
      return;
    }
    case "url": {
      const s = text(value);
      if (field.required && !s) add("Add a link.");
      else if (s && !URL_RE.test(s)) add("Links need to start with https://");
      return;
    }
    case "email": {
      const s = text(value);
      if (!s) {
        if (field.required) add("Add an email address.");
      } else if (!EMAIL_RE.test(s)) add("That doesn't look like an email address.");
      return;
    }
    case "number": {
      if (value === "" || value === null || value === undefined) {
        if (field.required) add("Add a number.");
        return;
      }
      const n = Number(value);
      if (!Number.isFinite(n)) add("Add a number.");
      else if (field.min !== undefined && n < field.min) add(`Must be ${field.min} or more.`);
      else if (field.max !== undefined && n > field.max) add(`Must be ${field.max} or less.`);
      return;
    }
    case "photo": {
      const src = text((value as { src?: unknown } | null | undefined)?.src);
      if (!field.optional && !src) add("Choose a photo.");
      return;
    }
    case "list": {
      const items = Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
      if (field.minItems && items.length < field.minItems) add(`Keep at least ${field.minItems} ${field.itemNoun}${field.minItems === 1 ? "" : "s"}.`);
      if (field.maxItems && items.length > field.maxItems) add(`At most ${field.maxItems} ${field.itemNoun}s.`);
      items.forEach((item, i) => {
        const title = text(item?.[field.titleField]) || `${field.itemNoun} ${i + 1}`;
        const short = title.length > 40 ? `${title.slice(0, 37)}…` : title;
        for (const sub of field.fields) {
          checkField(groupId, sub, getPath(item, sub.path), `${path}.${i}.${sub.path}`, `“${short}”`, out);
        }
      });
      return;
    }
    default:
      return;
  }
}

export function checkDoc(doc: Doc, value: unknown): Problem[] {
  const out: Problem[] = [];
  for (const group of doc.groups) {
    for (const field of group.fields) {
      checkField(group.id, field, getPath(value, field.path), field.path, "", out);
    }
  }
  return out;
}

/** Wording that is empty and allowed to be: never blocks publishing. */
export type BlankNote = {
  groupId: string;
  /** Full dot path of the field inside the section. */
  path: string;
  label: string;
  /** What leaving it empty means for the page. */
  message: string;
  field: Field;
};

export const BLANK_MESSAGE = "Left blank, so nothing shows here on your website.";

function noteBlank(groupId: string, field: Field, value: unknown, path: string, labelPrefix: string, out: BlankNote[]) {
  const label = labelPrefix ? `${labelPrefix} › ${field.label}` : field.label;
  switch (field.kind) {
    case "text":
    case "textarea":
    case "richtext":
    case "url":
    case "paragraphs":
    case "lines":
      if (!field.required && !displayValue(field, value)) out.push({ groupId, path, label, message: field.whenBlank ?? BLANK_MESSAGE, field });
      return;
    case "list": {
      const items = Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
      items.forEach((item, i) => {
        const title = text(item?.[field.titleField]) || `${field.itemNoun} ${i + 1}`;
        const short = title.length > 40 ? `${title.slice(0, 37)}…` : title;
        for (const sub of field.fields) {
          noteBlank(groupId, sub, getPath(item, sub.path), `${path}.${i}.${sub.path}`, `“${short}”`, out);
        }
      });
      return;
    }
    default:
      return;
  }
}

/** Every optional piece of wording that is empty right now (shown as a quiet note under the field). */
export function blankFields(doc: Doc, value: unknown): BlankNote[] {
  const out: BlankNote[] = [];
  for (const group of doc.groups) {
    for (const field of group.fields) {
      noteBlank(group.id, field, getPath(value, field.path), field.path, "", out);
    }
  }
  return out;
}

/**
 * The blanks this publish would introduce: empty now, but showing something on
 * the live site. Listed once in "Review your changes" so clearing a field is a
 * choice, not an accident. Wording that was already empty is not repeated.
 */
export function newlyBlank(doc: Doc, before: unknown, after: unknown): BlankNote[] {
  return blankFields(doc, after).filter((b) => displayValue(b.field, getPath(before, b.path)) !== "");
}
