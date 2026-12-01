"use client";

/**
 * Version history for one editor page: every publish with its date, what
 * changed, and buttons to look at or bring back that version. Restoring adds
 * a new entry on top, so nothing in the list is ever lost.
 */
import { useEffect, useState } from "react";
import type { RevisionListItem } from "@/lib/cms/store";
import type { Doc } from "@/lib/cms/schema";
import { listHistoryAction } from "@/app/admin/(panel)/content/actions";
import { Icon } from "../Icon";
import a from "../admin.module.css";
import { ChangeList } from "./ChangeList";
import c from "./cms.module.css";

const KIND_LABEL: Record<RevisionListItem["kind"], string> = {
  publish: "Published",
  restore: "Brought back an earlier version",
  baseline: "Starting point",
};

export type VersionRef = { id: string; when: string };

export function HistoryDrawer({
  doc,
  hasDraft,
  busy,
  onPreview,
  onRestore,
  onClose,
}: {
  doc: Doc;
  hasDraft: boolean;
  busy: boolean;
  onPreview: (v: VersionRef) => void;
  onRestore: (v: VersionRef) => Promise<string | null>;
  onClose: () => void;
}) {
  const [items, setItems] = useState<RevisionListItem[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [armed, setArmed] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    listHistoryAction(doc.id)
      .then((res) => {
        if (!alive) return;
        if (res.ok) setItems(res.items);
        else setLoadError(res.message);
      })
      .catch(() => alive && setLoadError("Couldn't load the history. Check your connection and try again."));
    return () => {
      alive = false;
    };
  }, [doc.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

  const restore = async (v: VersionRef) => {
    setError(null);
    const msg = await onRestore(v);
    if (msg) setError(msg);
  };

  const actions = (v: VersionRef, isLive: boolean) =>
    armed === v.id ? (
      <div className={c.revActions} role="group" aria-label="Confirm restore">
        <span className={a.small}>
          Your website changes right away{hasDraft ? ", and your unpublished changes on this page are replaced" : ""}. Restore?
        </span>
        <button type="button" className={`${a.btn} ${a.btnSm} ${a.btnPrimary}`} disabled={busy} onClick={() => restore(v)} autoFocus>
          {busy ? "Restoring…" : "Yes, restore"}
        </button>
        <button type="button" className={`${a.btn} ${a.btnSm} ${a.btnGhost}`} disabled={busy} onClick={() => setArmed(null)}>
          Cancel
        </button>
      </div>
    ) : (
      <div className={c.revActions}>
        <button type="button" className={`${a.btn} ${a.btnSm}`} onClick={() => onPreview(v)}>
          <Icon name="eye" size={15} /> Look at it
        </button>
        {isLive ? null : (
          <button type="button" className={`${a.btn} ${a.btnSm}`} onClick={() => setArmed(v.id)}>
            <Icon name="undo" size={15} /> Restore this version
          </button>
        )}
      </div>
    );

  return (
    <>
      <div className={c.drawerScrim} onClick={() => !busy && onClose()} />
      <aside className={c.drawer} role="dialog" aria-modal="true" aria-labelledby="history-title">
        <div className={c.drawerHead}>
          <div>
            <h2 id="history-title">History</h2>
            <p>Every time you publish this page, a copy is kept here with the date and time (New York). Restoring one never deletes the others.</p>
          </div>
          <button type="button" className={`${a.btn} ${a.btnSm} ${a.iconBtn}`} onClick={onClose} aria-label="Close history" disabled={busy}>
            <Icon name="close" size={16} />
          </button>
        </div>

        <div className={c.drawerBody}>
          {error ? (
            <p className={`${c.banner} ${c.bannerErr}`} role="alert" style={{ margin: "10px 18px 0" }}>
              {error}
            </p>
          ) : null}
          {loadError ? (
            <p className={`${c.banner} ${c.bannerErr}`} role="alert" style={{ margin: "10px 18px 0" }}>
              {loadError}
            </p>
          ) : null}
          {!items && !loadError ? <p className={a.empty}>Loading…</p> : null}

          {items ? (
            <ol className={c.timeline}>
              {items.length === 0 ? (
                <li className={`${c.rev} ${c.revLive}`}>
                  <div className={c.revWhen}>
                    Nothing published from here yet <span className={c.chipLive}>Live now</span>
                  </div>
                  <div className={c.revKind}>Your website is showing the original launch version of this page.</div>
                </li>
              ) : null}
              {items.map((it) => (
                <li key={it.id} className={`${c.rev} ${it.isLive ? c.revLive : ""}`}>
                  <div className={c.revWhen}>
                    {it.when}
                    {it.isLive ? <span className={c.chipLive}>Live now</span> : null}
                  </div>
                  <div className={c.revKind}>{KIND_LABEL[it.kind]}</div>
                  {it.kind === "baseline" ? (
                    <div className={c.revSummary}>{it.summary}</div>
                  ) : (
                    <div className={c.revSummary}>
                      <span className={a.muted}>Changed:</span> {it.summary}
                    </div>
                  )}
                  {it.note ? <div className={c.revNote}>“{it.note}”</div> : null}
                  {it.changes.length ? (
                    <details className={`${c.help} ${c.revDetails}`}>
                      <summary>See exactly what changed</summary>
                      <div style={{ marginTop: 10 }}>
                        <ChangeList changes={it.changes} past />
                      </div>
                    </details>
                  ) : null}
                  {actions({ id: it.id, when: it.when }, it.isLive)}
                </li>
              ))}
              <li className={c.rev}>
                <div className={c.revWhen}>Original launch version</div>
                <div className={c.revKind}>The wording and photos this page had when the website launched.</div>
                {actions({ id: "original", when: "the original launch version" }, false)}
              </li>
            </ol>
          ) : null}
        </div>
      </aside>
    </>
  );
}
