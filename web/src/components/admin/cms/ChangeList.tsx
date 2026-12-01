/** Before/after list shared by the publish review and the version history. */
import type { Change } from "@/lib/cms/schema";
import c from "./cms.module.css";

function Side({ kind, text, past }: { kind: "before" | "after"; text?: string; past?: boolean }) {
  const empty = !text;
  return (
    <div className={`${c.side} ${kind === "before" ? c.sideBefore : c.sideAfter}`}>
      <span className={c.sideLabel}>{kind === "before" ? (past ? "Before" : "Now on your site") : past ? "After" : "After publishing"}</span>
      <span className={empty ? c.sideEmpty : undefined}>{empty ? "(empty)" : text}</span>
    </div>
  );
}

function ChangeRow({ change, past }: { change: Change; past?: boolean }) {
  const tag =
    change.kind === "added" ? (
      <span className={`${c.tag} ${c.tagAdded}`}>Added</span>
    ) : change.kind === "removed" ? (
      <span className={`${c.tag} ${c.tagRemoved}`}>Removed</span>
    ) : change.kind === "moved" ? (
      <span className={`${c.tag} ${c.tagMoved}`}>Order</span>
    ) : null;

  return (
    <div className={c.change}>
      <div className={c.changeLabel}>
        {tag}
        <span>{change.label}</span>
      </div>
      {change.kind === "photo" || change.beforeSrc || change.afterSrc ? (
        <div className={c.thumbs}>
          {change.beforeSrc ? (
            /* eslint-disable-next-line @next/next/no-img-element -- admin-only thumbnails, may be data URLs */
            <img src={change.beforeSrc} alt="Photo before" className={c.thumb} />
          ) : null}
          {change.beforeSrc && change.afterSrc ? (
            <span className={c.arrow} aria-hidden>
              →
            </span>
          ) : null}
          {change.afterSrc ? (
            /* eslint-disable-next-line @next/next/no-img-element -- admin-only thumbnails, may be data URLs */
            <img src={change.afterSrc} alt={change.kind === "photo" ? "Photo after" : "Photo"} className={c.thumb} />
          ) : change.kind === "photo" ? (
            <span className={c.sideEmpty}>{past ? "New photo" : ""}</span>
          ) : null}
        </div>
      ) : null}
      {change.kind === "text" && !change.afterSrc ? (
        <div className={c.sides}>
          <Side kind="before" text={change.before} past={past} />
          <Side kind="after" text={change.after} past={past} />
        </div>
      ) : null}
      {change.kind === "added" && change.after && !change.afterSrc ? <div className={`${c.side} ${c.sideAfter}`}>{change.after}</div> : null}
    </div>
  );
}

export function ChangeList({ changes, past = false }: { changes: Change[]; past?: boolean }) {
  const groups = new Map<string, Change[]>();
  for (const ch of changes) groups.set(ch.group, [...(groups.get(ch.group) ?? []), ch]);
  return (
    <div className={c.changes} data-past={past ? "" : undefined}>
      {[...groups.entries()].map(([group, items]) => (
        <section key={group} className={c.changeGroup}>
          <h3>{group}</h3>
          {items.map((ch, i) => (
            <ChangeRow key={`${ch.label}-${i}`} change={ch} past={past} />
          ))}
        </section>
      ))}
    </div>
  );
}
