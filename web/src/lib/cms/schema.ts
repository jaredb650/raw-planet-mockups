/**
 * Shape of the "Website & legal" editor. Every editable thing on the public
 * site is described once here (label, where it shows, what kind of input it
 * is); the editor, the live preview, the "review changes" list and the version
 * history are all generated from that description.
 *
 * Pure types only, safe to import from client and server code.
 */
import type { SiteContentSection } from "@/lib/site-content-validate";

/** A {{token}} the site fills in by itself (prices, names, cutoffs). */
export type TokenDef = { token: string; label: string };

type Base = {
  /** Dot path inside the section (or inside a list item). */
  path: string;
  label: string;
  hint?: string;
  /** Must be filled in to publish. Without it the field may be left empty: the page hides that piece and the editor says so. */
  required?: boolean;
  /** Said under the field while it is empty, when "nothing shows here" isn't the whole story (a hidden button, say). */
  whenBlank?: string;
  maxLength?: number;
  /** Two short fields can share a row. */
  half?: boolean;
};

export type TextField = Base & { kind: "text"; placeholder?: string };
export type TextareaField = Base & { kind: "textarea"; rows?: number; tokens?: TokenDef[]; placeholder?: string };
/** string[] edited as one box; a blank line starts a new paragraph. */
export type ParagraphsField = Base & { kind: "paragraphs"; rows?: number };
/** string[] edited as one box; one entry per line. */
export type LinesField = Base & { kind: "lines"; rows?: number };
/** Long formatted text (headings, bullets, bold, links) for policies. */
export type RichTextField = Base & { kind: "richtext"; rows?: number; tokens?: TokenDef[] };
export type PhotoField = Base & { kind: "photo"; optional?: boolean; portrait?: boolean; compact?: boolean; deviceFocal?: string };
export type UrlField = Base & { kind: "url"; placeholder?: string };
export type EmailField = Base & { kind: "email" };
export type NumberField = Base & { kind: "number"; min?: number; max?: number; step?: number };
export type SelectField = Base & { kind: "select"; options: { value: string; label: string }[] };
export type ToggleField = Base & { kind: "toggle" };
export type ListField = Base & {
  kind: "list";
  /** Singular noun: "question", "co-host", "section". */
  itemNoun: string;
  /** Sub-field shown as each row's title while collapsed. */
  titleField: string;
  /** Stable identity for matching items between versions (falls back to position). */
  keyField?: string;
  /** Give newly added items a fresh `keyField` value in the editor. */
  autoKey?: boolean;
  fields: Field[];
  blank: Record<string, unknown>;
  maxItems?: number;
  minItems?: number;
  /** Chips above the list that narrow it by one sub-field (FAQ categories). */
  filterBy?: { path: string; options: { value: string; label: string }[] };
  /** Where each item sits in the live preview. */
  itemRegion?: (item: Record<string, unknown>) => string | undefined;
  /** Short and simple enough to edit without collapsing each row. */
  inline?: boolean;
};

export type Field =
  | TextField
  | TextareaField
  | ParagraphsField
  | LinesField
  | RichTextField
  | PhotoField
  | UrlField
  | EmailField
  | NumberField
  | SelectField
  | ToggleField
  | ListField;

export type Group = {
  id: string;
  title: string;
  /** One plain sentence: what this part of the page is. */
  about?: string;
  /** Marker on the public page (`data-cms`) this group scrolls to and highlights. */
  region?: string;
  /** Preview page the region lives on (defaults to the doc's first page). */
  page?: string;
  /** Only shown for this language/variant (waiver EN/ES). */
  variant?: string;
  fields: Field[];
  /** Extra one-line pointer under the fields ("Prices are edited in Experiences"). */
  note?: { text: string; href?: string; linkLabel?: string };
};

export type DocPage = { path: string; label: string };

export type Doc = {
  /** URL slug under /admin/content/. */
  id: string;
  title: string;
  /** One line on the hub card. */
  blurb: string;
  category: "pages" | "legal" | "sitewide";
  icon: string;
  /** Storage section this doc edits. */
  section: SiteContentSection;
  /** Top-level keys of the section this doc owns; empty = the whole section. */
  scopes: string[];
  /** Public pages this content appears on (first one is the default preview). */
  pages: DocPage[];
  /** Places outside the website that also use it. */
  alsoUsedIn?: string[];
  variants?: { id: string; label: string; query: string }[];
  groups: Group[];
  /** Policies & waiver: shows the lawyer-review tracker. */
  legal?: boolean;
};

/** One line in "Review your changes" / the version history. */
export type Change = {
  groupId: string;
  /** Group title the change belongs to. */
  group: string;
  /** Plain-language name of what changed. */
  label: string;
  kind: "text" | "photo" | "added" | "removed" | "moved";
  before?: string;
  after?: string;
  /** Photo sources (may be large data URLs; stripped before storing in history). */
  beforeSrc?: string;
  afterSrc?: string;
};
