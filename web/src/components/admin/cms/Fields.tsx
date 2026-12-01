"use client";

/**
 * Inputs for the Website & legal editor, rendered from the field descriptions
 * in lib/cms/docs.ts. Each one is controlled by the workspace: `value` in,
 * `onChange(next)` out, with any problem shown right under the field.
 */
import { useEffect, useId, useRef, useState } from "react";
import type { EditablePhoto } from "@/lib/site-content";
import { getPath, moveItem, setPath } from "@/lib/cms/paths";
import type { Field, ListField, RichTextField, TextareaField, TokenDef } from "@/lib/cms/schema";
import { Icon } from "../Icon";
import { SinglePhotoPicker } from "../PhotoPicker";
import a from "../admin.module.css";
import c from "./cms.module.css";

export type FieldCtx = {
  /** path → message for everything currently wrong in this doc. */
  problems: Map<string, string>;
  /** path → what it means for the page, for optional wording that is empty right now. */
  blanks: Map<string, string>;
  /** Tell the preview which part of the page is being worked on. */
  onRegion: (region: string | undefined) => void;
  /** A list item the workspace wants opened (after a click in the preview). */
  jump: { path: string; index: number; nonce: number } | null;
};

type Props = {
  field: Field;
  /** Full dot path of this field inside the section. */
  path: string;
  value: unknown;
  onChange: (next: unknown) => void;
  ctx: FieldCtx;
};

const str = (v: unknown) => (typeof v === "string" ? v : "");

/** Identity for a newly added list item, so it can be told apart from its neighbours in the history. */
let keySeq = 0;
function newItemKey(noun: string): string {
  keySeq += 1;
  return `${noun.replace(/\W+/g, "")}-${Date.now().toString(36)}${keySeq.toString(36)}`;
}

function Label({ htmlFor, field, length }: { htmlFor?: string; field: Field; length?: number }) {
  const max = field.maxLength;
  const showCount = max !== undefined && length !== undefined && length > max * 0.8;
  return (
    <span className={c.fLabel}>
      <label htmlFor={htmlFor}>{field.label}</label>
      {showCount ? (
        <span className={`${c.fCount} ${length! > max! ? c.fCountOver : ""}`}>
          {length} / {max}
        </span>
      ) : null}
    </span>
  );
}

/** Hint, then either what's wrong (blocks publishing) or a calm "this is empty" note (doesn't). */
function Notes({ field, error, blank, id }: { field: Field; error?: string; blank?: string; id: string }) {
  return (
    <>
      {field.hint ? (
        <span className={c.fHint} id={`${id}-hint`}>
          {field.hint}
        </span>
      ) : null}
      {error ? (
        <span className={c.fErr} id={`${id}-err`} role="alert">
          {error}
        </span>
      ) : blank ? (
        <span className={c.fBlank} id={`${id}-blank`}>
          <Icon name="alert" size={14} /> {blank}
        </span>
      ) : null}
    </>
  );
}

const describedBy = (field: Field, error: string | undefined, id: string, blank?: string) =>
  [field.hint ? `${id}-hint` : "", error ? `${id}-err` : blank ? `${id}-blank` : ""].filter(Boolean).join(" ") || undefined;

/** Inserts text at the caret of a textarea and returns the new value. */
function insertAtCaret(el: HTMLTextAreaElement | null, current: string, snippet: string): string {
  if (!el) return current + snippet;
  const start = el.selectionStart ?? current.length;
  const end = el.selectionEnd ?? current.length;
  const next = current.slice(0, start) + snippet + current.slice(end);
  el.focus();
  requestAnimationFrame(() => {
    el.selectionStart = el.selectionEnd = start + snippet.length;
  });
  return next;
}

function TokenBar({ tokens, onInsert }: { tokens: TokenDef[]; onInsert: (token: string) => void }) {
  return (
    <div className={c.tokens} onMouseDown={(e) => e.preventDefault()}>
      <span title="These fill themselves in from your settings, so the text stays right when a price or rule changes.">Add a live detail:</span>
      {tokens.map((t) => (
        <button key={t.token} type="button" className={c.tokenBtn} onClick={() => onInsert(t.token)} title={`Inserts ${t.token}`}>
          + {t.label}
        </button>
      ))}
    </div>
  );
}

function TextareaInput({ field, path, value, onChange, ctx }: Props & { field: TextareaField }) {
  const id = useId();
  const ref = useRef<HTMLTextAreaElement>(null);
  const v = str(value);
  const error = ctx.problems.get(path);
  const blank = ctx.blanks.get(path);
  return (
    <div className={c.f}>
      <Label htmlFor={id} field={field} length={v.length} />
      <textarea
        id={id}
        ref={ref}
        className={`${a.textarea} ${error ? c.invalid : ""}`}
        rows={field.rows ?? 3}
        value={v}
        placeholder={field.placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(field, error, id, blank)}
        onChange={(ev) => onChange(ev.target.value)}
      />
      {field.tokens?.length ? <TokenBar tokens={field.tokens} onInsert={(t) => onChange(insertAtCaret(ref.current, v, t))} /> : null}
      <Notes field={field} error={error} blank={blank} id={id} />
    </div>
  );
}

/** Formatted text: plain typing plus a few buttons, so nobody has to remember symbols. */
function RichTextInput({ field, path, value, onChange, ctx }: Props & { field: RichTextField }) {
  const id = useId();
  const ref = useRef<HTMLTextAreaElement>(null);
  const v = str(value);
  const error = ctx.problems.get(path);
  const blank = ctx.blanks.get(path);

  const wrap = (before: string, after: string, placeholder: string) => {
    const el = ref.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    const picked = v.slice(start, end) || placeholder;
    onChange(v.slice(0, start) + before + picked + after + v.slice(end));
    el.focus();
    requestAnimationFrame(() => {
      el.selectionStart = start + before.length;
      el.selectionEnd = start + before.length + picked.length;
    });
  };

  const linePrefix = (prefix: string, placeholder: string) => {
    const el = ref.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const lineStart = v.lastIndexOf("\n", start - 1) + 1;
    const lineEnd = v.indexOf("\n", start) === -1 ? v.length : v.indexOf("\n", start);
    const line = v.slice(lineStart, lineEnd).replace(/^(#{1,3}\s+|[-*]\s+)/, "");
    const text = line || placeholder;
    const needsGap = prefix.startsWith("#") && lineStart > 0 && v[lineStart - 2] !== "\n" ? "\n" : "";
    onChange(v.slice(0, lineStart) + needsGap + prefix + text + v.slice(lineEnd));
    el.focus();
    requestAnimationFrame(() => {
      const from = lineStart + needsGap.length + prefix.length;
      el.selectionStart = from;
      el.selectionEnd = from + text.length;
    });
  };

  return (
    <div className={c.f}>
      <Label htmlFor={id} field={field} length={v.length} />
      <div>
        {/* preventDefault on mousedown keeps the caret in the text box while a button is clicked */}
        <div className={c.toolbar} role="toolbar" aria-label="Formatting" onMouseDown={(e) => e.preventDefault()}>
          <button type="button" className={c.toolBtn} onClick={() => linePrefix("### ", "Heading")}>
            Heading
          </button>
          <button type="button" className={c.toolBtn} onClick={() => wrap("**", "**", "bold text")} style={{ fontWeight: 800 }}>
            Bold
          </button>
          <button type="button" className={c.toolBtn} onClick={() => linePrefix("- ", "List item")}>
            • List
          </button>
          <button type="button" className={c.toolBtn} onClick={() => wrap("[", "](https://)", "link text")}>
            Link
          </button>
        </div>
        <textarea
          id={id}
          ref={ref}
          className={`${a.textarea} ${c.richArea} ${error ? c.invalid : ""}`}
          rows={field.rows ?? 12}
          value={v}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(field, error, id, blank)}
          onChange={(ev) => onChange(ev.target.value)}
        />
      </div>
      {field.tokens?.length ? <TokenBar tokens={field.tokens} onInsert={(t) => onChange(insertAtCaret(ref.current, v, t))} /> : null}
      <details className={c.help}>
        <summary>How formatting works</summary>
        <ul>
          <li>Leave an empty line between paragraphs.</li>
          <li>
            Start a line with <code>###</code> for a heading, or <code>-</code> for a bullet point.
          </li>
          <li>
            Put <code>**</code> on both sides of words to make them bold.
          </li>
          <li>
            A link looks like <code>[words to click](/contact)</code> or <code>[words](https://example.com)</code>.
          </li>
          <li>
            Words in double curly brackets, like <code>{"{{contactEmail}}"}</code>, fill themselves in from your settings. The preview shows the real result.
          </li>
        </ul>
      </details>
      <Notes field={field} error={error} blank={blank} id={id} />
    </div>
  );
}

/** string[] shown as one text box. Keeps what was typed (blank lines and all) while the owner is typing. */
function MultiTextInput({ field, path, value, onChange, ctx, mode }: Props & { mode: "paragraphs" | "lines" }) {
  const id = useId();
  const joiner = mode === "paragraphs" ? "\n\n" : "\n";
  const split = (t: string) =>
    (mode === "paragraphs" ? t.split(/\r?\n\s*\r?\n/) : t.split(/\r?\n/)).map((s) => s.trim()).filter(Boolean);
  const [text, setText] = useState(() => (Array.isArray(value) ? value.map(str).join(joiner) : ""));
  const error = ctx.problems.get(path);
  const blank = ctx.blanks.get(path);
  const rows = "rows" in field && field.rows ? field.rows : 4;
  return (
    <div className={c.f}>
      <Label htmlFor={id} field={field} />
      <textarea
        id={id}
        className={`${a.textarea} ${error ? c.invalid : ""}`}
        rows={rows}
        value={text}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(field, error, id, blank)}
        onChange={(ev) => {
          setText(ev.target.value);
          onChange(split(ev.target.value));
        }}
      />
      <Notes field={field} error={error} blank={blank} id={id} />
    </div>
  );
}

function ListInput({ field, path, value, onChange, ctx }: Props & { field: ListField }) {
  const items = Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
  const [open, setOpen] = useState<number | null>(null);
  const [filter, setFilter] = useState<string>("all");
  const [confirm, setConfirm] = useState<number | null>(null);
  const [seenJump, setSeenJump] = useState(0);
  const rowRefs = useRef(new Map<number, HTMLDivElement>());
  const error = ctx.problems.get(path);

  // The owner clicked this item in the preview: open it (render-time adjustment, no effect needed).
  if (ctx.jump && ctx.jump.path === path && ctx.jump.nonce !== seenJump) {
    setSeenJump(ctx.jump.nonce);
    setOpen(ctx.jump.index);
    setFilter("all");
  }
  const jumpIndex = ctx.jump && ctx.jump.path === path ? ctx.jump.index : null;
  useEffect(() => {
    if (!seenJump || jumpIndex === null) return;
    const raf = requestAnimationFrame(() => rowRefs.current.get(jumpIndex)?.scrollIntoView({ block: "start", behavior: "smooth" }));
    return () => cancelAnimationFrame(raf);
  }, [seenJump, jumpIndex]);

  const update = (idx: number, sub: string, next: unknown) => onChange(items.map((it, i) => (i === idx ? setPath(it, sub, next) : it)));
  const add = () => {
    const blank: Record<string, unknown> = { ...field.blank };
    if (field.autoKey && field.keyField) blank[field.keyField] = newItemKey(field.itemNoun);
    if (field.filterBy && filter !== "all") blank[field.filterBy.path] = filter;
    onChange([...items, blank]);
    setOpen(items.length);
    setConfirm(null);
    const idx = items.length;
    requestAnimationFrame(() => rowRefs.current.get(idx)?.scrollIntoView({ block: "center", behavior: "smooth" }));
  };
  const remove = (idx: number) => {
    onChange(items.filter((_, i) => i !== idx));
    setConfirm(null);
    setOpen(null);
  };
  const move = (idx: number, dir: -1 | 1) => {
    onChange(moveItem(items, idx, dir));
    if (open === idx) setOpen(idx + dir);
    else if (open === idx + dir) setOpen(idx);
  };

  const atMax = field.maxItems !== undefined && items.length >= field.maxItems;
  const atMin = field.minItems !== undefined && items.length <= field.minItems;
  const visible = (it: Record<string, unknown>) => !field.filterBy || filter === "all" || it[field.filterBy.path] === filter;
  const hasProblem = (idx: number) => {
    const prefix = `${path}.${idx}.`;
    for (const k of ctx.problems.keys()) if (k.startsWith(prefix)) return true;
    return false;
  };

  const tools = (idx: number, title: string) => (
    <span className={c.itemTools}>
      <button type="button" className={c.miniBtn} disabled={idx === 0} onClick={() => move(idx, -1)} aria-label={`Move “${title}” up`} title="Move up">
        <Icon name="up" size={16} />
      </button>
      <button type="button" className={c.miniBtn} disabled={idx === items.length - 1} onClick={() => move(idx, 1)} aria-label={`Move “${title}” down`} title="Move down">
        <Icon name="down" size={16} />
      </button>
      <button
        type="button"
        className={`${c.miniBtn} ${c.miniDanger}`}
        disabled={atMin}
        onClick={() => setConfirm(confirm === idx ? null : idx)}
        aria-label={`Remove “${title}”`}
        title={atMin ? `Keep at least ${field.minItems}` : "Remove"}
      >
        <Icon name="trash" size={16} />
      </button>
    </span>
  );

  const confirmRow = (idx: number) =>
    confirm === idx ? (
      <div className={c.confirmRow} role="group" aria-label="Confirm remove">
        <span>Remove this {field.itemNoun}? It leaves your website when you publish.</span>
        <button type="button" className={`${a.btn} ${a.btnSm} ${a.btnDangerSolid}`} onClick={() => remove(idx)} autoFocus>
          Remove
        </button>
        <button type="button" className={`${a.btn} ${a.btnSm} ${a.btnGhost}`} onClick={() => setConfirm(null)}>
          Keep
        </button>
      </div>
    ) : null;

  return (
    <div className={`${c.list} ${c.full}`}>
      <div className={c.listHead}>
        <span className={c.listLabel}>
          {field.label} <span className={a.muted}>({items.length})</span>
        </span>
        {field.filterBy ? (
          <div className={c.filters} role="group" aria-label="Show">
            {[{ value: "all", label: "All" }, ...field.filterBy.options].map((o) => {
              const n = o.value === "all" ? items.length : items.filter((it) => it[field.filterBy!.path] === o.value).length;
              return (
                <button key={o.value} type="button" className={`${c.filter} ${filter === o.value ? c.filterOn : ""}`} aria-pressed={filter === o.value} onClick={() => setFilter(o.value)}>
                  {o.label} {n}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {items.length === 0 ? <p className={c.emptyList}>Nothing here yet.</p> : null}

      {items.map((item, idx) => {
        if (!visible(item)) return null;
        const rawTitle = str(item[field.titleField]).trim();
        const title = rawTitle || `New ${field.itemNoun}`;
        const region = field.itemRegion?.(item);
        const rowKey = `${field.keyField ? str(item[field.keyField]) : ""}#${idx}`;
        const setRef = (el: HTMLDivElement | null) => {
          if (el) rowRefs.current.set(idx, el);
          else rowRefs.current.delete(idx);
        };

        if (field.inline) {
          return (
            <div key={rowKey} ref={setRef} className={`${c.item} ${c.itemOpen}`}>
              <div className={c.itemInline}>
                <div className={c.itemInlineHead}>
                  <span className={`${c.itemTitle} ${rawTitle ? "" : c.itemTitleEmpty}`}>{title}</span>
                  {tools(idx, title)}
                </div>
                <div className={c.fieldGrid}>
                  {field.fields.map((sub) => (
                    <div key={sub.path} className={c.full}>
                      <FieldView field={sub} path={`${path}.${idx}.${sub.path}`} value={getPath(item, sub.path)} onChange={(next) => update(idx, sub.path, next)} ctx={ctx} />
                    </div>
                  ))}
                </div>
              </div>
              {confirmRow(idx)}
            </div>
          );
        }

        const isOpen = open === idx;
        return (
          <div key={rowKey} ref={setRef} className={`${c.item} ${isOpen ? c.itemOpen : ""}`}>
            <div className={c.itemRow}>
              <button
                type="button"
                className={c.itemToggle}
                aria-expanded={isOpen}
                onClick={() => {
                  setOpen(isOpen ? null : idx);
                  setConfirm(null);
                  if (!isOpen && region) ctx.onRegion(region);
                }}
              >
                <Icon name={isOpen ? "down" : "right"} size={15} />
                <span className={`${c.itemTitle} ${rawTitle ? "" : c.itemTitleEmpty}`}>{title}</span>
                {hasProblem(idx) ? <span className={c.chipProblem}>Needs a fix</span> : null}
              </button>
              {tools(idx, title)}
            </div>
            {confirmRow(idx)}
            {isOpen ? (
              <div className={c.itemBody} onFocusCapture={() => region && ctx.onRegion(region)}>
                <div className={c.fieldGrid}>
                  {field.fields.map((sub) => (
                    <div key={sub.path} className={sub.half ? undefined : c.full}>
                      <FieldView field={sub} path={`${path}.${idx}.${sub.path}`} value={getPath(item, sub.path)} onChange={(next) => update(idx, sub.path, next)} ctx={ctx} />
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        );
      })}

      <button type="button" className={`${a.btn} ${a.btnSm} ${c.addBtn}`} onClick={add} disabled={atMax}>
        <Icon name="plus" size={15} /> Add {/^[aeiou]/i.test(field.itemNoun) ? "an" : "a"} {field.itemNoun}
      </button>
      {error ? (
        <span className={c.fErr} role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}

export function FieldView(props: Props) {
  const { field, path, value, onChange, ctx } = props;
  const id = useId();
  const error = ctx.problems.get(path);
  const blank = ctx.blanks.get(path);

  switch (field.kind) {
    case "textarea":
      return <TextareaInput {...props} field={field} />;
    case "richtext":
      return <RichTextInput {...props} field={field} />;
    case "paragraphs":
    case "lines":
      return <MultiTextInput {...props} mode={field.kind} />;
    case "list":
      return <ListInput {...props} field={field} />;
    case "photo": {
      const photo = (value ?? null) as EditablePhoto | null;
      return (
        <div className={c.f}>
          <SinglePhotoPicker
            label={field.label}
            hint={field.hint}
            value={photo}
            onChange={(next) => {
              if (next || field.optional) onChange(next);
            }}
            allowRemove={field.optional}
            compact={field.compact}
            portrait={field.portrait}
            deviceFocal={field.deviceFocal ? { fallback: field.deviceFocal } : undefined}
          />
          {error ? (
            <span className={c.fErr} role="alert">
              {error}
            </span>
          ) : null}
        </div>
      );
    }
    case "toggle":
      return (
        <div className={c.f}>
          <label className={c.switch}>
            <input type="checkbox" checked={Boolean(value)} onChange={(ev) => onChange(ev.target.checked)} aria-describedby={describedBy(field, error, id)} />
            <span>{field.label}</span>
          </label>
          <Notes field={field} error={error} id={id} />
        </div>
      );
    case "select":
      return (
        <div className={c.f}>
          <Label htmlFor={id} field={field} />
          <select id={id} className={a.select} value={str(value)} onChange={(ev) => onChange(ev.target.value)} aria-describedby={describedBy(field, error, id)}>
            {field.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <Notes field={field} error={error} id={id} />
        </div>
      );
    case "number": {
      const shown = value === undefined || value === null ? "" : String(value);
      return (
        <div className={c.f}>
          <Label htmlFor={id} field={field} />
          <input
            id={id}
            type="number"
            inputMode="decimal"
            className={`${a.input} ${error ? c.invalid : ""}`}
            value={shown}
            min={field.min}
            max={field.max}
            step={field.step ?? 1}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy(field, error, id)}
            onChange={(ev) => onChange(ev.target.value === "" ? (field.required ? "" : 0) : Number(ev.target.value))}
          />
          <Notes field={field} error={error} id={id} />
        </div>
      );
    }
    case "url": {
      const v = str(value);
      const valid = /^https?:\/\/\S+$/i.test(v.trim());
      return (
        <div className={c.f}>
          <span className={c.fLabel}>
            <label htmlFor={id}>{field.label}</label>
            {valid ? (
              <a href={v.trim()} target="_blank" rel="noopener noreferrer" className={c.fLink}>
                Open link ↗
              </a>
            ) : null}
          </span>
          <input
            id={id}
            type="url"
            inputMode="url"
            className={`${a.input} ${error ? c.invalid : ""}`}
            value={v}
            placeholder={field.placeholder}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy(field, error, id, blank)}
            onChange={(ev) => onChange(ev.target.value)}
          />
          <Notes field={field} error={error} blank={blank} id={id} />
        </div>
      );
    }
    case "email":
    case "text": {
      const v = str(value);
      return (
        <div className={c.f}>
          <Label htmlFor={id} field={field} length={v.length} />
          <input
            id={id}
            type={field.kind === "email" ? "email" : "text"}
            className={`${a.input} ${error ? c.invalid : ""}`}
            value={v}
            placeholder={field.kind === "text" ? field.placeholder : undefined}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy(field, error, id, blank)}
            onChange={(ev) => onChange(ev.target.value)}
          />
          <Notes field={field} error={error} blank={blank} id={id} />
        </div>
      );
    }
  }
}
