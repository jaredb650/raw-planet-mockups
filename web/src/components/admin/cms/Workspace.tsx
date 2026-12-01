"use client";

/**
 * The Website & legal editing screen for one page of the site.
 *
 * Left: the page's content, grouped the way it appears on the page.
 * Right: the real page, live, showing exactly what the owner has typed.
 *
 * Typing autosaves a private draft (the public site is untouched). "Review &
 * publish" lists every change before it goes live, and History can bring any
 * earlier version back.
 */
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  clearLegalReviewAction,
  discardDraftAction,
  markLegalReviewedAction,
  publishAction,
  restoreVersionAction,
  saveDraftAction,
} from "@/app/admin/(panel)/content/actions";
import { blankFields, checkDoc, newlyBlank } from "@/lib/cms/check";
import { diffDoc, displayValue } from "@/lib/cms/diff";
import { DOCS, docForRegion, getDoc } from "@/lib/cms/docs";
import { getPath, pickScopes, setPath } from "@/lib/cms/paths";
import type { Group } from "@/lib/cms/schema";
import type { LegalStatus } from "@/lib/cms/store";
import { Icon } from "../Icon";
import a from "../admin.module.css";
import { FieldView, type FieldCtx } from "./Fields";
import { HistoryDrawer, type VersionRef } from "./HistoryDrawer";
import { PreviewPane, type Device, type PreviewHandle } from "./PreviewPane";
import { PublishDialog } from "./PublishDialog";
import c from "./cms.module.css";

type SaveState = "idle" | "saving" | "saved" | "error";
type Hint = { text: string; href?: string; label?: string };

const AUTOSAVE_MS = 650;

/** One-line taste of what's inside a closed group ("Our experiences"). */
function peek(group: Group, value: unknown): string {
  const parts: string[] = [];
  for (const f of group.fields) {
    if (f.kind === "photo" || f.kind === "toggle" || f.kind === "select" || f.kind === "number") continue;
    const s = displayValue(f, getPath(value, f.path)).replace(/\s+/g, " ").trim();
    if (!s) continue;
    parts.push(s);
    if (f.kind !== "text" || parts.join(" ").length > 28 || parts.length === 2) break;
  }
  return parts.join(" ");
}

export function Workspace({
  docId,
  published,
  draft,
  legal: initialLegal,
  focus,
}: {
  docId: string;
  published: unknown;
  draft: unknown | null;
  legal: LegalStatus | null;
  /** Region to open first (when arriving from "that's edited over there"). */
  focus?: string;
}) {
  const doc = getDoc(docId)!;
  const scopes = doc.scopes;

  const [baseline, setBaseline] = useState<unknown>(published);
  const [value, setValue] = useState<unknown>(draft ?? published);
  const [resetKey, setResetKey] = useState(0);
  const [variant, setVariant] = useState<string | null>(doc.variants?.[0]?.id ?? null);
  const groups = useMemo(() => doc.groups.filter((g) => !g.variant || g.variant === variant), [doc, variant]);

  const firstGroup = (focus ? groups.find((g) => g.region === focus) : undefined) ?? groups[0];
  const [openGroup, setOpenGroup] = useState<string | null>(firstGroup?.id ?? null);
  const [page, setPage] = useState<string>(firstGroup?.page ?? doc.pages[0].path);
  const [device, setDevice] = useState<Device>("desktop");
  const [view, setView] = useState<"edit" | "preview">("edit");
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [notice, setNotice] = useState<{ tone: "ok" | "err"; text: string } | null>(null);
  const [hint, setHint] = useState<Hint | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [version, setVersion] = useState<VersionRef | null>(null);
  const [busy, setBusy] = useState(false);
  const [discardArmed, setDiscardArmed] = useState(false);
  const [legal, setLegal] = useState<LegalStatus | null>(initialLegal);
  const [jump, setJump] = useState<FieldCtx["jump"]>(null);

  const changes = useMemo(() => diffDoc(doc, baseline, value), [doc, baseline, value]);
  const problems = useMemo(() => checkDoc(doc, value), [doc, value]);
  const problemMap = useMemo(() => new Map(problems.map((p) => [p.path, p.message])), [problems]);
  // Optional wording that is empty: noted under each field, and the ones this publish would newly empty are listed in the review.
  const blankMap = useMemo(() => new Map(blankFields(doc, value).map((b) => [b.path, b.message])), [doc, value]);
  const blanked = useMemo(() => newlyBlank(doc, baseline, value), [doc, baseline, value]);
  const changedGroups = useMemo(() => new Set(changes.map((ch) => ch.groupId)), [changes]);
  const problemGroups = useMemo(() => new Set(problems.map((p) => p.groupId)), [problems]);

  const preview = useRef<PreviewHandle>(null);
  const latest = useRef(value);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inflight = useRef(false);
  const queued = useRef(false);
  const groupEls = useRef(new Map<string, HTMLElement>());

  useEffect(() => {
    latest.current = value;
  });

  /* ------------------------------ autosave ------------------------------ */

  const flush = useCallback(async () => {
    if (inflight.current) {
      queued.current = true;
      return;
    }
    inflight.current = true;
    try {
      do {
        queued.current = false;
        const res = await saveDraftAction(docId, JSON.stringify(pickScopes(latest.current, scopes)));
        if (res.ok) {
          setSaveState("saved");
          preview.current?.refresh();
        } else {
          setSaveState("error");
        }
      } while (queued.current);
    } catch {
      setSaveState("error");
    } finally {
      inflight.current = false;
    }
  }, [docId, scopes]);

  const cancelPending = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  const edit = (path: string, next: unknown) => {
    setValue((prev: unknown) => setPath(prev, path, next));
    setNotice(null);
    setDiscardArmed(false);
    if (version) setVersion(null);
    setSaveState("saving");
    cancelPending();
    timer.current = setTimeout(() => {
      timer.current = null;
      void flush();
    }, AUTOSAVE_MS);
  };

  // Leaving with an edit still waiting to save: send it on the way out.
  useEffect(() => {
    return () => {
      if (timer.current) {
        clearTimeout(timer.current);
        void saveDraftAction(docId, JSON.stringify(pickScopes(latest.current, scopes)));
      }
    };
  }, [docId, scopes]);

  useEffect(() => {
    if (saveState !== "saving") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [saveState]);

  /* --------------------------- preview linking -------------------------- */

  const showGroup = (g: Group | undefined, opts: { flash?: boolean } = {}) => {
    if (!g) return;
    const target = g.page ?? doc.pages[0].path;
    if (target !== page) setPage(target);
    preview.current?.focus(g.region, { flash: opts.flash ?? true });
  };

  const toggleGroup = (g: Group) => {
    const opening = openGroup !== g.id;
    setOpenGroup(opening ? g.id : null);
    setHint(null);
    if (opening) showGroup(g);
  };

  const revealGroup = (g: Group) => {
    setOpenGroup(g.id);
    setView("edit");
    setHint(null);
    requestAnimationFrame(() => groupEls.current.get(g.id)?.scrollIntoView({ block: "start", behavior: "smooth" }));
  };

  const onSelect = (region: string) => {
    for (const g of groups) {
      for (const f of g.fields) {
        if (f.kind !== "list" || !f.itemRegion) continue;
        const items = getPath(value, f.path);
        const idx = Array.isArray(items) ? items.findIndex((it) => f.itemRegion!(it as Record<string, unknown>) === region) : -1;
        if (idx >= 0) {
          revealGroup(g);
          setJump((prev) => ({ path: f.path, index: idx, nonce: (prev?.nonce ?? 0) + 1 }));
          preview.current?.focus(region, { scroll: false });
          return;
        }
      }
    }
    const own = groups.find((g) => g.region === region);
    if (own) {
      revealGroup(own);
      preview.current?.focus(region, { scroll: false });
      return;
    }
    const other = docForRegion(region, doc.id);
    if (other) setHint({ text: `That part is edited under “${other.title}”.`, href: `/admin/content/${other.id}?focus=${encodeURIComponent(region)}`, label: `Open ${other.title}` });
  };

  const onNavigate = (path: string) => {
    if (doc.pages.some((p) => p.path === path)) {
      setPage(path);
      return;
    }
    const other = DOCS.find((d) => d.id !== doc.id && d.pages[0].path === path);
    setHint(
      other
        ? { text: `Links are switched off in the preview. “${other.title}” has its own editor.`, href: `/admin/content/${other.id}`, label: `Open ${other.title}` }
        : { text: "Links are switched off in the preview, so you stay on the page you're editing." },
    );
  };

  /* ------------------------- publish / discard / restore ----------------- */

  const adopt = (nextPublished: unknown, nextLegal: LegalStatus | null | undefined) => {
    cancelPending();
    setBaseline(nextPublished);
    setValue(nextPublished);
    setResetKey((k) => k + 1);
    setSaveState("idle");
    setVersion(null);
    setDiscardArmed(false);
    if (nextLegal !== undefined && nextLegal !== null) setLegal(nextLegal);
    preview.current?.refresh();
  };

  const publish = async (note: string) => {
    setBusy(true);
    setPublishError(null);
    cancelPending();
    try {
      const res = await publishAction(docId, JSON.stringify(pickScopes(value, scopes)), note);
      if (!res.ok) {
        setPublishError(res.message);
        return;
      }
      adopt(res.published, res.legal);
      setDialogOpen(false);
      setNotice({ tone: "ok", text: res.message });
    } catch {
      setPublishError("Couldn't reach the server. Check your connection and try again. Your draft is safe.");
    } finally {
      setBusy(false);
    }
  };

  const discard = async () => {
    setBusy(true);
    cancelPending();
    try {
      const res = await discardDraftAction(docId);
      if (!res.ok) {
        setNotice({ tone: "err", text: res.message });
        return;
      }
      adopt(res.published, undefined);
      setNotice({ tone: "ok", text: "Unpublished changes discarded. This matches your live website again." });
    } catch {
      setNotice({ tone: "err", text: "Couldn't reach the server. Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  };

  const restore = async (v: VersionRef): Promise<string | null> => {
    setBusy(true);
    cancelPending();
    try {
      const res = await restoreVersionAction(docId, v.id);
      if (!res.ok) return res.message;
      adopt(res.published, res.legal);
      setHistoryOpen(false);
      setNotice({ tone: res.changed ? "ok" : "err", text: res.message });
      return null;
    } catch {
      return "Couldn't reach the server. Check your connection and try again.";
    } finally {
      setBusy(false);
    }
  };

  const showProblem = (p: { groupId: string; path: string }) => {
    const g = doc.groups.find((x) => x.id === p.groupId);
    if (!g) return;
    if (g.variant && g.variant !== variant) setVariant(g.variant);
    setDialogOpen(false);
    const list = g.fields.find((f) => f.kind === "list" && p.path.startsWith(`${f.path}.`));
    if (list) {
      const idx = Number(p.path.slice(list.path.length + 1).split(".")[0]);
      if (Number.isInteger(idx)) setJump((prev) => ({ path: list.path, index: idx, nonce: (prev?.nonce ?? 0) + 1 }));
    }
    revealGroup(g);
  };

  const switchVariant = (id: string) => {
    setVariant(id);
    const first = doc.groups.find((g) => g.variant === id);
    setOpenGroup(first?.id ?? null);
    preview.current?.focus(first?.region, { flash: true });
  };

  /* -------------------------------- render ------------------------------ */

  const variantQuery = doc.variants?.find((v) => v.id === variant)?.query;
  const mode = version ? `v.${doc.id}.${version.id}` : "draft";
  const src = `${page}?rp_preview=${mode}${variantQuery ? `&${variantQuery}` : ""}`;
  const dirty = changes.length > 0;
  const ctx: FieldCtx = {
    problems: problemMap,
    blanks: blankMap,
    onRegion: (region) => preview.current?.focus(region, { flash: false }),
    jump,
  };

  const status =
    saveState === "error" ? (
      <span className={`${c.status} ${c.statusErr}`} role="status">
        <span className={c.dot} /> Couldn&rsquo;t save your draft. Check your connection.
      </span>
    ) : dirty ? (
      <span className={`${c.status} ${c.statusDraft}`} role="status">
        <span className={c.dot} />
        {changes.length === 1 ? "1 unpublished change" : `${changes.length} unpublished changes`}
        <span className={c.statusSub}>{saveState === "saving" ? "· saving draft…" : "· draft saved, not live yet"}</span>
      </span>
    ) : (
      <span className={`${c.status} ${c.statusLive}`} role="status">
        <Icon name="check" size={15} /> Everything here is live
      </span>
    );

  const livePage = doc.pages.find((p) => p.path === page) ?? doc.pages[0];

  return (
    <div className={c.ws}>
      <header className={c.bar}>
        <div className={c.barTitle}>
          <Link href="/admin/content" className={c.barBack}>
            <Icon name="left" size={13} /> Website &amp; legal
          </Link>
          <h1>{doc.title}</h1>
        </div>
        {status}
        <div className={c.barActions}>
          <div className={`${c.variant} ${c.viewSwitch}`} role="group" aria-label="Show">
            <button type="button" className={`${c.variantBtn} ${view === "edit" ? c.variantOn : ""}`} aria-pressed={view === "edit"} onClick={() => setView("edit")}>
              Edit
            </button>
            <button type="button" className={`${c.variantBtn} ${view === "preview" ? c.variantOn : ""}`} aria-pressed={view === "preview"} onClick={() => setView("preview")}>
              Preview
            </button>
          </div>
          <button type="button" className={`${a.btn} ${a.btnSm}`} onClick={() => setHistoryOpen(true)}>
            <Icon name="history" size={15} /> History
          </button>
          {dirty ? (
            discardArmed ? (
              <span className={a.row} role="group" aria-label="Confirm discard">
                <span className={a.small}>Throw away your unpublished changes here?</span>
                <button type="button" className={`${a.btn} ${a.btnSm} ${a.btnDangerSolid}`} onClick={discard} disabled={busy} autoFocus>
                  {busy ? "Working…" : "Discard"}
                </button>
                <button type="button" className={`${a.btn} ${a.btnSm} ${a.btnGhost}`} onClick={() => setDiscardArmed(false)} disabled={busy}>
                  Keep
                </button>
              </span>
            ) : (
              <button type="button" className={`${a.btn} ${a.btnSm} ${a.btnGhost}`} onClick={() => setDiscardArmed(true)}>
                Discard changes
              </button>
            )
          ) : null}
          <button
            type="button"
            className={`${a.btn} ${a.btnPrimary} ${c.publishBtn}`}
            disabled={!dirty || busy}
            onClick={() => {
              setPublishError(null);
              setDialogOpen(true);
            }}
            title={dirty ? undefined : "Change something first"}
          >
            Review &amp; publish {dirty ? <span className={c.count}>{changes.length}</span> : null}
          </button>
        </div>
      </header>

      <div className={c.cols} data-view={view}>
        <div className={c.editor}>
          {notice ? (
            <div className={`${c.banner} ${notice.tone === "ok" ? c.bannerOk : c.bannerErr}`} role="status">
              <span>{notice.text}</span>
              {notice.tone === "ok" && livePage.path !== "/waiver/preview" ? (
                <a href={livePage.path} target="_blank" rel="noopener noreferrer">
                  See it live ↗
                </a>
              ) : null}
            </div>
          ) : null}

          {doc.legal && legal ? <LegalCard docId={docId} status={legal} onChange={setLegal} /> : null}

          {doc.alsoUsedIn?.length ? (
            <p className={`${c.banner} ${c.bannerInfo}`}>
              <span>
                <strong>These details are used everywhere.</strong> Besides the website: {doc.alsoUsedIn.join(" · ")}.
              </span>
            </p>
          ) : null}

          {doc.variants ? (
            <div className={a.rowBetween}>
              <span className={a.small}>
                <strong>Language.</strong> Each language is edited separately; one publish saves both.
              </span>
              <div className={c.variant} role="group" aria-label="Language">
                {doc.variants.map((v) => (
                  <button key={v.id} type="button" className={`${c.variantBtn} ${variant === v.id ? c.variantOn : ""}`} aria-pressed={variant === v.id} onClick={() => switchVariant(v.id)}>
                    {v.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div key={resetKey} className={c.editor}>
            {groups.map((g) => {
              const isOpen = openGroup === g.id;
              const pageLabel = doc.pages.find((p) => p.path === (g.page ?? doc.pages[0].path))?.label;
              return (
                <section
                  key={g.id}
                  className={`${c.group} ${isOpen ? c.groupOpen : ""}`}
                  ref={(el) => {
                    if (el) groupEls.current.set(g.id, el);
                    else groupEls.current.delete(g.id);
                  }}
                >
                  <button type="button" className={c.groupHead} aria-expanded={isOpen} onClick={() => toggleGroup(g)}>
                    <span className={c.groupText}>
                      <span className={c.groupTitle}>
                        {g.title}
                        {problemGroups.has(g.id) ? <span className={c.chipProblem}>Needs a fix</span> : changedGroups.has(g.id) ? <span className={c.chipDraft}>Edited</span> : null}
                      </span>
                      {isOpen ? g.about ? <p className={c.groupAbout}>{g.about}</p> : null : <p className={c.groupPeek}>{peek(g, value) || g.about || ""}</p>}
                    </span>
                    <span className={c.chev}>
                      <Icon name="down" size={18} />
                    </span>
                  </button>
                  {isOpen ? (
                    <div className={c.groupBody} onFocusCapture={() => g.region && preview.current?.focus(g.region, { flash: false, scroll: false })}>
                      {g.region && pageLabel ? (
                        <span className={c.where}>
                          <Icon name="eye" size={14} /> Shows on the {pageLabel}.
                          <button
                            type="button"
                            className={c.whereBtn}
                            onClick={() => {
                              showGroup(g);
                              setView("preview");
                            }}
                          >
                            Show me where
                          </button>
                        </span>
                      ) : null}
                      <div className={c.fieldGrid}>
                        {g.fields.map((f) => (
                          <div key={f.path} className={f.half ? undefined : c.full}>
                            <FieldView field={f} path={f.path} value={getPath(value, f.path)} onChange={(next) => edit(f.path, next)} ctx={ctx} />
                          </div>
                        ))}
                      </div>
                      {g.note ? (
                        <p className={c.groupNote}>
                          {g.note.text} {g.note.href ? <Link href={g.note.href}>{g.note.linkLabel ?? "here"}</Link> : null}.
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </section>
              );
            })}
          </div>
        </div>

        <PreviewPane
          ref={preview}
          src={src}
          title={`Preview of the ${livePage.label}`}
          pages={doc.pages}
          page={page}
          onPage={(p) => {
            setPage(p);
            setHint(null);
          }}
          device={device}
          onDevice={setDevice}
          onSelect={onSelect}
          onNavigate={onNavigate}
          note={
            version ? (
              <div className={`${c.pvNote} ${c.pvNoteVersion}`} role="status">
                <span>
                  You&rsquo;re looking at <strong>{version.id === "original" ? "the original launch version" : `the version from ${version.when}`}</strong>. Your website hasn&rsquo;t changed.
                </span>
                <span className={a.row}>
                  <button type="button" className={`${a.btn} ${a.btnSm} ${a.btnPrimary}`} disabled={busy} onClick={() => restore(version).then((msg) => msg && setNotice({ tone: "err", text: msg }))}>
                    {busy ? "Restoring…" : "Restore this version"}
                  </button>
                  <button type="button" className={`${a.btn} ${a.btnSm}`} onClick={() => setVersion(null)}>
                    Back to my draft
                  </button>
                </span>
              </div>
            ) : hint ? (
              <div className={`${c.pvNote} ${c.pvNoteHint}`} role="status">
                <span>{hint.text}</span>
                <span className={a.row}>
                  {hint.href ? (
                    <Link href={hint.href} className={`${a.btn} ${a.btnSm}`}>
                      {hint.label}
                    </Link>
                  ) : null}
                  <button type="button" className={`${a.btn} ${a.btnSm} ${a.btnGhost}`} onClick={() => setHint(null)}>
                    OK
                  </button>
                </span>
              </div>
            ) : null
          }
        />
      </div>

      {dialogOpen ? (
        <PublishDialog doc={doc} changes={changes} problems={problems} blanked={blanked} busy={busy} error={publishError} onPublish={publish} onClose={() => setDialogOpen(false)} onShowProblem={showProblem} />
      ) : null}

      {historyOpen ? (
        <HistoryDrawer
          doc={doc}
          hasDraft={dirty}
          busy={busy}
          onClose={() => setHistoryOpen(false)}
          onRestore={restore}
          onPreview={(v) => {
            setVersion(v);
            setHistoryOpen(false);
            setView("preview");
          }}
        />
      ) : null}
    </div>
  );
}

/** Admin-only tracker for whether a lawyer has read the current legal wording. Never shown publicly. */
function LegalCard({ docId, status, onChange }: { docId: string; status: LegalStatus; onChange: (s: LegalStatus) => void }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (fn: () => Promise<{ ok: true; legal: LegalStatus } | { ok: false; message: string }>) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fn();
      if (res.ok) {
        onChange(res.legal);
        setName("");
      } else setError(res.message);
    } catch {
      setError("Couldn't reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  };

  if (status.state === "current") {
    return (
      <div className={`${c.legal} ${c.legalOk}`}>
        <div className={c.legalTitle}>
          <Icon name="shield" size={16} /> Reviewed by {status.reviewer} on {status.when}
        </div>
        <p className={a.muted}>The live wording hasn&rsquo;t changed since. If you publish a change to it, this will remind you to have it looked at again.</p>
        <div>
          <button type="button" className={a.linkBtn} disabled={busy} onClick={() => run(() => clearLegalReviewAction(docId))}>
            Clear this record
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={c.legal}>
      <div className={c.legalTitle}>
        <Icon name="alert" size={16} />
        {status.state === "stale" ? `Changed since ${status.reviewer} reviewed it on ${status.when}` : "Not yet reviewed by a lawyer"}
      </div>
      <p className={a.muted}>
        {status.state === "stale"
          ? "The live wording is different from what was reviewed. Ask your lawyer to read the current version, then record it here."
          : "This wording is a careful starting draft, not legal advice. Have a New York lawyer read it before you rely on it, then record it here. Only you see this note."}
      </p>
      <form
        className={c.legalForm}
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => markLegalReviewedAction(docId, name));
        }}
      >
        <input className={`${a.input} ${a.inputSm}`} value={name} onChange={(e) => setName(e.target.value)} placeholder="Lawyer or firm name" aria-label="Lawyer or firm who reviewed it" maxLength={120} />
        <button type="submit" className={`${a.btn} ${a.btnSm}`} disabled={busy || name.trim().length < 2}>
          Mark live wording as reviewed
        </button>
      </form>
      {error ? (
        <span className={c.fErr} role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}
