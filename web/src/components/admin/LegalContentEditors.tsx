"use client";

import { useState } from "react";
import { FAQ_CATEGORIES, type FaqCategory, type FaqEntry } from "@/content/site";
import {
  slugifyAnchor,
  type CookieRow,
  type EditableFaqContent,
  type EditableWaiverContent,
  type PoliciesContent,
  type PolicySection,
  type WaiverClause,
  type WaiverLangContent,
} from "@/lib/site-content";
import { ActionForm, InlineMessage, SubmitButton } from "./ActionForm";
import { Panel } from "./PageHeader";
import { Pill } from "./Pill";
import type { FormAction } from "./types";
import a from "./admin.module.css";
import e from "./exp.module.css";
import c from "./content.module.css";

function moveItem<T>(arr: T[], idx: number, dir: -1 | 1): T[] {
  const next = idx + dir;
  if (next < 0 || next >= arr.length) return arr;
  const copy = [...arr];
  [copy[idx], copy[next]] = [copy[next], copy[idx]];
  return copy;
}

/* ================================================================== */
/* 1. FAQ Editor                                                       */
/* ================================================================== */

const FAQ_TOKENS = [
  "{productionPrice}",
  "{djPrice}",
  "{meditationPrice}",
  "{cancellation}",
  "{djMin}",
  "{meditationMin}",
  "{meditationMax}",
];

export function FaqContentEditor({ initial, action }: { initial: EditableFaqContent; action: FormAction }) {
  const [title, setTitle] = useState(initial.title);
  const [lede, setLede] = useState(initial.lede);
  const [askTitle, setAskTitle] = useState(initial.askTitle);
  const [askBody, setAskBody] = useState(initial.askBody);
  const [entries, setEntries] = useState<FaqEntry[]>(initial.entries);
  const [filter, setFilter] = useState<"all" | FaqCategory>("all");

  const payload: EditableFaqContent = {
    title,
    lede,
    askTitle,
    askBody,
    entries,
  };

  function addFaq() {
    const category: FaqCategory = filter === "all" ? "experiences" : filter;
    setEntries([{ category, q: "", a: "", home: false }, ...entries]);
  }

  return (
    <ActionForm action={action} hideMessage className={a.stack}>
      <input type="hidden" name="payload" value={JSON.stringify(payload)} />

      <Panel title="FAQ page header & bottom callout">
        <div className={a.panelBody}>
          <div className={a.form}>
            <div className={a.formRow}>
              <div className={a.field}>
                <label htmlFor="faq-title">Page title</label>
                <input id="faq-title" className={a.input} value={title} onChange={(ev) => setTitle(ev.target.value)} required />
              </div>
              <div className={a.field}>
                <label htmlFor="faq-ask-t">Bottom CTA heading</label>
                <input id="faq-ask-t" className={a.input} value={askTitle} onChange={(ev) => setAskTitle(ev.target.value)} required />
              </div>
            </div>
            <div className={a.formRow}>
              <div className={a.field}>
                <label htmlFor="faq-lede">Page intro</label>
                <textarea id="faq-lede" className={a.textarea} rows={2} value={lede} onChange={(ev) => setLede(ev.target.value)} required />
              </div>
              <div className={a.field}>
                <label htmlFor="faq-ask-b">Bottom CTA description</label>
                <textarea id="faq-ask-b" className={a.textarea} rows={2} value={askBody} onChange={(ev) => setAskBody(ev.target.value)} required />
              </div>
            </div>
          </div>
        </div>
      </Panel>

      <Panel
        title={`Questions & answers (${entries.length})`}
        action={
          <button type="button" className={`${a.btn} ${a.btnSm}`} onClick={addFaq}>
            + Add question
          </button>
        }
      >
        <div className={a.panelBody}>
          <div className={a.form}>
            <div className={a.row} style={{ flexWrap: "wrap", gap: 6 }}>
              <button
                type="button"
                className={`${a.btn} ${a.btnSm} ${filter === "all" ? a.btnPrimary : ""}`}
                onClick={() => setFilter("all")}
              >
                All ({entries.length})
              </button>
              {FAQ_CATEGORIES.map((cat) => {
                const count = entries.filter((x) => x.category === cat.id).length;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    className={`${a.btn} ${a.btnSm} ${filter === cat.id ? a.btnPrimary : ""}`}
                    onClick={() => setFilter(cat.id)}
                  >
                    {cat.title} ({count})
                  </button>
                );
              })}
            </div>

            <div className={c.tokenBar}>
              <span>Auto-updated placeholders you can use in answers:</span>
              {FAQ_TOKENS.map((t) => (
                <code key={t} className={c.tokenChip}>
                  {t}
                </code>
              ))}
            </div>

            <div className={c.itemList}>
              {entries.map((entry, idx) => {
                if (filter !== "all" && entry.category !== filter) return null;
                return (
                  <div key={idx} className={c.itemCard}>
                    <div className={c.itemHead}>
                      <div className={a.row} style={{ flexWrap: "wrap" }}>
                        <select
                          className={`${a.select} ${a.inputSm}`}
                          value={entry.category}
                          aria-label={`FAQ ${idx + 1} category`}
                          onChange={(ev) => {
                            const next = [...entries];
                            next[idx] = { ...entry, category: ev.target.value as FaqCategory };
                            setEntries(next);
                          }}
                        >
                          {FAQ_CATEGORIES.map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              {cat.title}
                            </option>
                          ))}
                        </select>
                        <label className={a.check} style={{ margin: 0 }}>
                          <input
                            type="checkbox"
                            checked={Boolean(entry.home)}
                            onChange={(ev) => {
                              const next = [...entries];
                              next[idx] = { ...entry, home: ev.target.checked };
                              setEntries(next);
                            }}
                          />
                          <span className={a.small}>Show on Home page</span>
                        </label>
                      </div>
                      <div className={a.row}>
                        <button
                          type="button"
                          className={`${a.btn} ${a.btnSm} ${a.btnGhost}`}
                          disabled={idx === 0}
                          onClick={() => setEntries(moveItem(entries, idx, -1))}
                          aria-label="Move up"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className={`${a.btn} ${a.btnSm} ${a.btnGhost}`}
                          disabled={idx === entries.length - 1}
                          onClick={() => setEntries(moveItem(entries, idx, 1))}
                          aria-label="Move down"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          className={`${a.btn} ${a.btnSm} ${a.btnDanger}`}
                          onClick={() => setEntries(entries.filter((_, i) => i !== idx))}
                        >
                          Remove
                        </button>
                      </div>
                    </div>

                    <div className={a.field}>
                      <label>Question</label>
                      <input
                        className={a.input}
                        value={entry.q}
                        required
                        placeholder="e.g. Do I need any musical experience?"
                        onChange={(ev) => {
                          const next = [...entries];
                          next[idx] = { ...entry, q: ev.target.value };
                          setEntries(next);
                        }}
                      />
                    </div>
                    <div className={a.field}>
                      <label>Answer</label>
                      <textarea
                        className={a.textarea}
                        rows={3}
                        value={entry.a}
                        required
                        placeholder="Write a clear, concise answer…"
                        onChange={(ev) => {
                          const next = [...entries];
                          next[idx] = { ...entry, a: ev.target.value };
                          setEntries(next);
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </Panel>

      <div className={e.save}>
        <InlineMessage />
        <SubmitButton pendingText="Saving…">Save FAQs</SubmitButton>
      </div>
    </ActionForm>
  );
}

/* ================================================================== */
/* 2. Policies & Legal Editor                                          */
/* ================================================================== */

const POLICY_TOKENS = ["{{legalName}}", "{{businessName}}", "{{city}}", "{{contactEmail}}", "{{rescheduleLimit}}", "{{cookiesTable}}"];

export function PoliciesContentEditor({ initial, action }: { initial: PoliciesContent; action: FormAction }) {
  const [title, setTitle] = useState(initial.title);
  const [lede, setLede] = useState(initial.lede);
  const [lastUpdated, setLastUpdated] = useState(initial.lastUpdated);
  const [sections, setSections] = useState<PolicySection[]>(initial.sections);
  const [cookiesTable, setCookiesTable] = useState<CookieRow[]>(initial.cookiesTable);

  const payload: PoliciesContent = {
    title,
    lede,
    lastUpdated,
    sections,
    cookiesTable,
  };

  function setToday() {
    const formatted = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric" }).format(new Date());
    setLastUpdated(formatted);
  }

  function updateSection(idx: number, patch: Partial<PolicySection>) {
    setSections((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  }

  function addSection() {
    setSections((prev) => [
      ...prev,
      {
        id: `policy-${prev.length + 1}`,
        navLabel: "New policy",
        title: "New policy section",
        body: "Write the policy text here.",
      },
    ]);
  }

  return (
    <ActionForm action={action} hideMessage className={a.stack}>
      <input type="hidden" name="payload" value={JSON.stringify(payload)} />

      <Panel title="Policies & legal page header">
        <div className={a.panelBody}>
          <div className={a.form}>
            <div className={a.formRow}>
              <div className={a.field}>
                <label htmlFor="pol-title">Page title</label>
                <input id="pol-title" className={a.input} value={title} onChange={(ev) => setTitle(ev.target.value)} required />
              </div>
              <div className={a.field}>
                <label htmlFor="pol-updated">“Last updated” date shown at bottom</label>
                <div className={a.row}>
                  <input
                    id="pol-updated"
                    className={a.input}
                    style={{ flex: 1 }}
                    value={lastUpdated}
                    onChange={(ev) => setLastUpdated(ev.target.value)}
                    required
                  />
                  <button type="button" className={`${a.btn} ${a.btnSm}`} onClick={setToday}>
                    Today
                  </button>
                </div>
              </div>
            </div>
            <div className={a.field}>
              <label htmlFor="pol-lede">Page intro</label>
              <textarea id="pol-lede" className={a.textarea} rows={2} value={lede} onChange={(ev) => setLede(ev.target.value)} required />
            </div>

            <div className={c.tokenBar}>
              <span>Formatting:</span>
              <code className={c.tokenChip}>### Subheading</code>
              <code className={c.tokenChip}>- Bullet item</code>
              <code className={c.tokenChip}>**bold**</code>
              <code className={c.tokenChip}>[link text](/path)</code>
            </div>
            <div className={c.tokenBar}>
              <span>Dynamic placeholders:</span>
              {POLICY_TOKENS.map((t) => (
                <code key={t} className={c.tokenChip}>
                  {t}
                </code>
              ))}
            </div>
          </div>
        </div>
      </Panel>

      <Panel
        title={`Legal & policy sections (${sections.length})`}
        action={
          <button type="button" className={`${a.btn} ${a.btnSm}`} onClick={addSection}>
            + Add section
          </button>
        }
      >
        <div className={a.panelBody}>
          <div className={c.itemList}>
            {sections.map((sec, idx) => (
              <details key={`${sec.id}-${idx}`} className={c.policyDetails} open={idx === 0}>
                <summary>
                  <span>
                    {sec.title || "Untitled section"}{" "}
                    <span className={`${a.small} ${a.muted}`} style={{ fontWeight: 400 }}>
                      #{sec.id}
                    </span>
                  </span>
                  <span className={a.row}>
                    {sec.showCancellationTable && <Pill tone="accent">Live cancellation table</Pill>}
                    {sec.showCookiesTable && <Pill tone="accent">Cookies table</Pill>}
                    {sec.showContactBox && <Pill tone="accent">Contact card</Pill>}
                  </span>
                </summary>
                <div className={c.policyBody}>
                  <div className={c.itemHead}>
                    <span className={`${a.small} ${a.muted}`}>Section {idx + 1} of {sections.length}</span>
                    <div className={a.row}>
                      <button
                        type="button"
                        className={`${a.btn} ${a.btnSm} ${a.btnGhost}`}
                        disabled={idx === 0}
                        onClick={() => setSections(moveItem(sections, idx, -1))}
                      >
                        ↑ Move up
                      </button>
                      <button
                        type="button"
                        className={`${a.btn} ${a.btnSm} ${a.btnGhost}`}
                        disabled={idx === sections.length - 1}
                        onClick={() => setSections(moveItem(sections, idx, 1))}
                      >
                        ↓ Move down
                      </button>
                      <button
                        type="button"
                        className={`${a.btn} ${a.btnSm} ${a.btnDanger}`}
                        disabled={sections.length <= 1}
                        onClick={() => setSections(sections.filter((_, i) => i !== idx))}
                      >
                        Remove
                      </button>
                    </div>
                  </div>

                  <div className={a.formRow} style={{ ["--cols" as string]: 3 }}>
                    <div className={a.field}>
                      <label>Section heading</label>
                      <input
                        className={a.input}
                        value={sec.title}
                        required
                        onChange={(ev) => updateSection(idx, { title: ev.target.value })}
                      />
                    </div>
                    <div className={a.field}>
                      <label>Jump-link menu label</label>
                      <input
                        className={a.input}
                        value={sec.navLabel}
                        required
                        onChange={(ev) => updateSection(idx, { navLabel: ev.target.value })}
                      />
                    </div>
                    <div className={a.field}>
                      <label>URL anchor (#id)</label>
                      <input
                        className={a.input}
                        value={sec.id}
                        placeholder="e.g. terms"
                        onChange={(ev) => updateSection(idx, { id: slugifyAnchor(ev.target.value, sec.id) })}
                      />
                    </div>
                  </div>

                  <div className={a.field}>
                    <label>Section text</label>
                    <textarea
                      className={a.textarea}
                      rows={10}
                      value={sec.body}
                      onChange={(ev) => updateSection(idx, { body: ev.target.value })}
                    />
                  </div>

                  <div className={a.row} style={{ flexWrap: "wrap", gap: 16 }}>
                    <label className={a.check} style={{ margin: 0 }}>
                      <input
                        type="checkbox"
                        checked={Boolean(sec.showCancellationTable)}
                        onChange={(ev) => updateSection(idx, { showCancellationTable: ev.target.checked })}
                      />
                      <span className={a.small}>Show live cancellation cutoffs table (synced from Experiences)</span>
                    </label>
                    <label className={a.check} style={{ margin: 0 }}>
                      <input
                        type="checkbox"
                        checked={Boolean(sec.showCookiesTable)}
                        onChange={(ev) => updateSection(idx, { showCookiesTable: ev.target.checked })}
                      />
                      <span className={a.small}>Show Cookie &amp; storage table</span>
                    </label>
                    <label className={a.check} style={{ margin: 0 }}>
                      <input
                        type="checkbox"
                        checked={Boolean(sec.showContactBox)}
                        onChange={(ev) => updateSection(idx, { showContactBox: ev.target.checked })}
                      />
                      <span className={a.small}>Show legal business contact box</span>
                    </label>
                  </div>
                </div>
              </details>
            ))}
          </div>
        </div>
      </Panel>

      <Panel
        title="Cookie & storage table rows"
        action={
          <button
            type="button"
            className={`${a.btn} ${a.btnSm}`}
            onClick={() => setCookiesTable([...cookiesTable, { technology: "", purpose: "", type: "" }])}
          >
            + Add row
          </button>
        }
      >
        <div className={a.panelBody}>
          <div className={c.itemList}>
            {cookiesTable.map((row, idx) => (
              <div key={idx} className={c.itemCard}>
                <div className={a.formRow} style={{ ["--cols" as string]: 2 }}>
                  <div className={a.field}>
                    <label>Technology / Cookie</label>
                    <input
                      className={a.input}
                      value={row.technology}
                      required
                      placeholder="e.g. Stripe Checkout"
                      onChange={(ev) => {
                        const next = [...cookiesTable];
                        next[idx] = { ...row, technology: ev.target.value };
                        setCookiesTable(next);
                      }}
                    />
                  </div>
                  <div className={a.field}>
                    <label>Category</label>
                    <div className={a.row}>
                      <input
                        className={a.input}
                        style={{ flex: 1 }}
                        value={row.type}
                        required
                        placeholder="e.g. Strictly necessary"
                        onChange={(ev) => {
                          const next = [...cookiesTable];
                          next[idx] = { ...row, type: ev.target.value };
                          setCookiesTable(next);
                        }}
                      />
                      <button
                        type="button"
                        className={`${a.btn} ${a.btnSm} ${a.btnDanger}`}
                        onClick={() => setCookiesTable(cookiesTable.filter((_, i) => i !== idx))}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
                <div className={a.field}>
                  <label>Purpose</label>
                  <textarea
                    className={a.textarea}
                    rows={2}
                    value={row.purpose}
                    required
                    onChange={(ev) => {
                      const next = [...cookiesTable];
                      next[idx] = { ...row, purpose: ev.target.value };
                      setCookiesTable(next);
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </Panel>

      <div className={e.save}>
        <InlineMessage />
        <SubmitButton pendingText="Saving…">Save policies &amp; legal</SubmitButton>
      </div>
    </ActionForm>
  );
}

/* ================================================================== */
/* 3. Participation Waiver & Recording Release Editor                  */
/* ================================================================== */

export function WaiverContentEditor({ initial, action }: { initial: EditableWaiverContent; action: FormAction }) {
  const [version, setVersion] = useState(initial.version);
  const [en, setEn] = useState<WaiverLangContent>(initial.en);
  const [es, setEs] = useState<WaiverLangContent>(initial.es);
  const [lang, setLang] = useState<"en" | "es">("en");

  const current = lang === "en" ? en : es;
  const setCurrent = (updater: (prev: WaiverLangContent) => WaiverLangContent) => {
    if (lang === "en") setEn(updater);
    else setEs(updater);
  };

  const payload: EditableWaiverContent = { version, en, es };

  function updateClause(idx: number, patch: Partial<WaiverClause>) {
    setCurrent((prev) => ({
      ...prev,
      sections: prev.sections.map((cl, i) => (i === idx ? { ...cl, ...patch } : cl)),
    }));
  }

  return (
    <ActionForm action={action} hideMessage className={a.stack}>
      <input type="hidden" name="payload" value={JSON.stringify(payload)} />

      <Panel title="Waiver versioning & legal recordkeeping">
        <div className={a.panelBody}>
          <div className={a.form}>
            <p className={a.hint} style={{ marginTop: 0 }}>
              Every guest signature permanently stores the exact waiver text and version they signed. Editing the agreement below only updates future waivers—if you change any wording and leave the version as-is, it will automatically bump (e.g.{" "}
              <code>{initial.version}</code> → next version).
            </p>
            <div className={a.formRow}>
              <div className={a.field}>
                <label htmlFor="w-ver">Current version tag</label>
                <input id="w-ver" className={a.input} value={version} onChange={(ev) => setVersion(ev.target.value)} required />
                <span className={a.hint}>Stored alongside each signature (with -en or -es).</span>
              </div>
              <div className={a.field}>
                <label>Editing language</label>
                <div className={a.row}>
                  <button
                    type="button"
                    className={`${a.btn} ${lang === "en" ? a.btnPrimary : ""}`}
                    onClick={() => setLang("en")}
                  >
                    English (EN)
                  </button>
                  <button
                    type="button"
                    className={`${a.btn} ${lang === "es" ? a.btnPrimary : ""}`}
                    onClick={() => setLang("es")}
                  >
                    Español (ES)
                  </button>
                </div>
                <span className={a.hint}>Both English and Spanish versions are saved together.</span>
              </div>
            </div>
          </div>
        </div>
      </Panel>

      <Panel
        title={lang === "en" ? "English agreement & clauses" : "Acuerdo y cláusulas en español"}
        action={
          <button
            type="button"
            className={`${a.btn} ${a.btnSm}`}
            onClick={() =>
              setCurrent((prev) => ({
                ...prev,
                sections: [...prev.sections, { heading: `${prev.sections.length + 1}. `, body: "" }],
              }))
            }
          >
            + Add clause
          </button>
        }
      >
        <div className={a.panelBody}>
          <div className={a.form}>
            <div className={a.field}>
              <label>Waiver title</label>
              <input
                className={a.input}
                value={current.title}
                onChange={(ev) => setCurrent((prev) => ({ ...prev, title: ev.target.value }))}
                required
              />
            </div>
            <div className={a.field}>
              <label>Introduction paragraph</label>
              <textarea
                className={a.textarea}
                rows={3}
                value={current.intro}
                onChange={(ev) => setCurrent((prev) => ({ ...prev, intro: ev.target.value }))}
                required
              />
            </div>

            <div className={c.itemList}>
              {current.sections.map((clause, idx) => (
                <div key={idx} className={c.itemCard}>
                  <div className={c.itemHead}>
                    <span className={c.itemTitle}>Clause {idx + 1}</span>
                    <div className={a.row}>
                      <button
                        type="button"
                        className={`${a.btn} ${a.btnSm} ${a.btnGhost}`}
                        disabled={idx === 0}
                        onClick={() => setCurrent((prev) => ({ ...prev, sections: moveItem(prev.sections, idx, -1) }))}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className={`${a.btn} ${a.btnSm} ${a.btnGhost}`}
                        disabled={idx === current.sections.length - 1}
                        onClick={() => setCurrent((prev) => ({ ...prev, sections: moveItem(prev.sections, idx, 1) }))}
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className={`${a.btn} ${a.btnSm} ${a.btnDanger}`}
                        disabled={current.sections.length <= 1}
                        onClick={() =>
                          setCurrent((prev) => ({ ...prev, sections: prev.sections.filter((_, i) => i !== idx) }))
                        }
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                  <div className={a.field}>
                    <label>Heading</label>
                    <input
                      className={a.input}
                      value={clause.heading}
                      required
                      onChange={(ev) => updateClause(idx, { heading: ev.target.value })}
                    />
                  </div>
                  <div className={a.field}>
                    <label>Clause text</label>
                    <textarea
                      className={a.textarea}
                      rows={4}
                      value={clause.body}
                      required
                      onChange={(ev) => updateClause(idx, { body: ev.target.value })}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className={c.itemCard}>
              <span className={c.itemTitle}>Recording &amp; photo release clause (optional guest consent)</span>
              <div className={a.field}>
                <label>Heading</label>
                <input
                  className={a.input}
                  value={current.recording.heading}
                  required
                  onChange={(ev) =>
                    setCurrent((prev) => ({ ...prev, recording: { ...prev.recording, heading: ev.target.value } }))
                  }
                />
              </div>
              <div className={a.field}>
                <label>Clause text</label>
                <textarea
                  className={a.textarea}
                  rows={4}
                  value={current.recording.body}
                  required
                  onChange={(ev) =>
                    setCurrent((prev) => ({ ...prev, recording: { ...prev.recording, body: ev.target.value } }))
                  }
                />
              </div>
            </div>

            <div className={c.itemCard}>
              <span className={c.itemTitle}>Minors / parent &amp; guardian clause</span>
              <div className={a.field}>
                <label>Heading</label>
                <input
                  className={a.input}
                  value={current.minor.heading}
                  required
                  onChange={(ev) => setCurrent((prev) => ({ ...prev, minor: { ...prev.minor, heading: ev.target.value } }))}
                />
              </div>
              <div className={a.field}>
                <label>Clause text</label>
                <textarea
                  className={a.textarea}
                  rows={4}
                  value={current.minor.body}
                  required
                  onChange={(ev) => setCurrent((prev) => ({ ...prev, minor: { ...prev.minor, body: ev.target.value } }))}
                />
              </div>
            </div>

            <div className={c.itemCard}>
              <span className={c.itemTitle}>Signature checkbox labels</span>
              <div className={a.field}>
                <label>Required agreement checkbox</label>
                <input
                  className={a.input}
                  value={current.agreeLabel}
                  required
                  onChange={(ev) => setCurrent((prev) => ({ ...prev, agreeLabel: ev.target.value }))}
                />
              </div>
              <div className={a.field}>
                <label>Optional photo/video release checkbox</label>
                <input
                  className={a.input}
                  value={current.recordingLabel}
                  required
                  onChange={(ev) => setCurrent((prev) => ({ ...prev, recordingLabel: ev.target.value }))}
                />
              </div>
              <div className={a.field}>
                <label>Helper note under photo/video checkbox</label>
                <input
                  className={a.input}
                  value={current.recordingHint}
                  required
                  onChange={(ev) => setCurrent((prev) => ({ ...prev, recordingHint: ev.target.value }))}
                />
              </div>
            </div>
          </div>
        </div>
      </Panel>

      <div className={e.save}>
        <InlineMessage />
        <SubmitButton pendingText="Saving…">Save waiver (EN &amp; ES)</SubmitButton>
      </div>
    </ActionForm>
  );
}
