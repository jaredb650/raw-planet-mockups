/**
 * Friendly checks run in the editor as the owner types, so problems show up
 * next to the field instead of as a server error on publish. The server still
 * re-validates everything (site-content-validate.ts). Pure.
 */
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
