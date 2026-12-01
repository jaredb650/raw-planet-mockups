"use client";

/** "Review your changes": the last look before anything goes live. */
import { useEffect, useState } from "react";
import type { BlankNote, Problem } from "@/lib/cms/check";
import type { Change, Doc } from "@/lib/cms/schema";
import a from "../admin.module.css";
import { ChangeList } from "./ChangeList";
import c from "./cms.module.css";

export function PublishDialog({
  doc,
  changes,
  problems,
  blanked,
  busy,
  error,
  onPublish,
  onClose,
  onShowProblem,
}: {
  doc: Doc;
  changes: Change[];
  problems: Problem[];
  /** Wording this publish empties. A heads-up only: it never blocks publishing. */
  blanked: BlankNote[];
  busy: boolean;
  error: string | null;
  onPublish: (note: string) => void;
  onClose: () => void;
  onShowProblem: (p: { groupId: string; path: string }) => void;
}) {
  const [note, setNote] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = prev;
    };
  }, [busy, onClose]);

  const blocked = problems.length > 0;
  const n = changes.length;

  return (
    <div className={c.scrim} onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className={c.dialog} role="dialog" aria-modal="true" aria-labelledby="publish-title">
        <div className={c.dialogHead}>
          <h2 id="publish-title">Review your changes</h2>
          <p>
            {n === 1 ? "1 change" : `${n} changes`} to <strong>{doc.title}</strong>. Nothing is live until you press Publish, and you can always go back to an earlier version from History.
          </p>
        </div>

        <div className={c.dialogBody}>
          <div className={c.pages}>
            <span className={a.muted}>Updates:</span>
            {doc.pages.map((p) => (
              <span key={p.path} className={c.pageChip}>
                {p.label}
              </span>
            ))}
            {doc.alsoUsedIn?.map((t) => (
              <span key={t} className={`${c.pageChip} ${c.pageChipAlt}`}>
                {t}
              </span>
            ))}
          </div>

          {blocked ? (
            <div>
              <p className={a.strong} style={{ marginBottom: 8 }}>
                {problems.length === 1 ? "One thing needs fixing first" : `${problems.length} things need fixing first`}
              </p>
              <ul className={c.problemList}>
                {problems.slice(0, 8).map((p) => (
                  <li key={p.path}>
                    <span>
                      <strong>{p.label}:</strong> {p.message}
                    </span>
                    <button type="button" className={a.linkBtn} onClick={() => onShowProblem(p)}>
                      Show me
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {blanked.length ? (
            <div>
              <p className={a.strong} style={{ marginBottom: 4 }}>
                {blanked.length === 1 ? "You left 1 field blank" : `You left ${blanked.length} fields blank`}
              </p>
              <p className={a.muted} style={{ marginBottom: 8 }}>
                That&rsquo;s fine if you meant to. A blank field is simply left off your website.
              </p>
              <ul className={`${c.problemList} ${c.blankList}`}>
                {blanked.slice(0, 8).map((b) => (
                  <li key={b.path}>
                    <span>
                      <strong>{b.label}:</strong> {b.message}
                    </span>
                    <button type="button" className={a.linkBtn} onClick={() => onShowProblem(b)}>
                      Show me
                    </button>
                  </li>
                ))}
              </ul>
              {blanked.length > 8 ? <p className={a.muted} style={{ marginTop: 6 }}>And {blanked.length - 8} more.</p> : null}
            </div>
          ) : null}

          <ChangeList changes={changes} />

          {doc.section === "waiver" ? (
            <p className={`${c.banner} ${c.bannerInfo}`}>
              Guests who sign from now on get this new wording, saved as a new version. Everyone who already signed keeps the exact wording they agreed to.
            </p>
          ) : null}
          {doc.section === "policies" ? (
            <p className={`${c.banner} ${c.bannerInfo}`}>If the policy wording changed, the “Last updated” date on the page moves to today.</p>
          ) : null}
          {doc.legal ? (
            <p className={`${c.banner} ${c.bannerWarn}`}>This is legal wording. If you are changing what you promise guests, have your lawyer read it before or soon after you publish.</p>
          ) : null}

          <div className={a.field}>
            <label htmlFor="publish-note">Note for your history (optional)</label>
            <input
              id="publish-note"
              className={a.input}
              value={note}
              maxLength={200}
              placeholder="For example: new winter headline"
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          {error ? (
            <p className={`${c.banner} ${c.bannerErr}`} role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <div className={c.dialogFoot}>
          <button type="button" className={`${a.btn} ${a.btnGhost}`} onClick={onClose} disabled={busy}>
            Keep editing
          </button>
          <button type="button" className={`${a.btn} ${a.btnPrimary}`} onClick={() => onPublish(note)} disabled={busy || blocked} autoFocus={!blocked}>
            {busy ? "Publishing…" : "Publish to website"}
          </button>
        </div>
      </div>
    </div>
  );
}
