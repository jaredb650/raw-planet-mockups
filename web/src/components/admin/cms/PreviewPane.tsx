"use client";

/**
 * The live preview beside the editor: the real public page in a frame, showing
 * the owner's draft. Talks to components/site/PreviewBridge inside the frame
 * to refresh after each autosave, scroll to the part being edited, and hear
 * about clicks on the page.
 */
import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";
import { Icon } from "../Icon";
import a from "../admin.module.css";
import c from "./cms.module.css";

export type PreviewHandle = {
  /** Re-render the page with the latest saved draft (keeps scroll position). */
  refresh: () => void;
  /** Outline (and scroll to) one part of the page; undefined clears the outline. */
  focus: (region: string | undefined, opts?: { flash?: boolean; scroll?: boolean }) => void;
};

export type Device = "desktop" | "phone";

/** Wide enough for the site's desktop layout, narrow enough to stay readable when shrunk into the pane. */
const DESKTOP_W = 1120;
const PHONE_W = 390;
const PHONE_H = 800;

export function PreviewPane({
  ref,
  src,
  title,
  pages,
  page,
  onPage,
  device,
  onDevice,
  note,
  onSelect,
  onNavigate,
}: {
  ref: Ref<PreviewHandle>;
  src: string;
  title: string;
  pages: { path: string; label: string }[];
  page: string;
  onPage: (path: string) => void;
  device: Device;
  onDevice: (d: Device) => void;
  note?: ReactNode;
  onSelect: (region: string) => void;
  onNavigate: (path: string) => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const region = useRef<string | undefined>(undefined);
  const ready = useRef(false);
  const handlers = useRef({ onSelect, onNavigate });
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    handlers.current = { onSelect, onNavigate };
  });

  const post = (msg: Record<string, unknown>) => {
    try {
      frame.current?.contentWindow?.postMessage({ source: "rp-editor", ...msg }, window.location.origin);
    } catch {
      // The frame is between pages; the next "ready" will catch it up.
    }
  };

  useImperativeHandle(ref, () => ({
    refresh: () => {
      if (ready.current) post({ type: "refresh" });
    },
    focus: (r, opts) => {
      region.current = r;
      if (ready.current) post({ type: "focus", region: r ?? null, flash: opts?.flash ?? false, scroll: opts?.scroll ?? true });
    },
  }));

  // A new address means a fresh page load: wait for it to say it's ready.
  useEffect(() => {
    ready.current = false;
  }, [src]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow) return;
      const d = e.data as { source?: string; type?: string; region?: string; path?: string } | null;
      if (!d || d.source !== "rp-preview") return;
      if (d.type === "ready") {
        ready.current = true;
        setLoadedSrc(frame.current?.getAttribute("src") ?? null);
        if (region.current) post({ type: "focus", region: region.current, flash: true, scroll: true });
      } else if (d.type === "select" && typeof d.region === "string") {
        handlers.current.onSelect(d.region);
      } else if (d.type === "navigate" && typeof d.path === "string") {
        handlers.current.onNavigate(d.path);
      }
    };
    window.addEventListener("message", onMessage);
    // The page may have finished loading before this listener existed.
    post({ type: "hello" });
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const r = entry.contentRect;
      setSize({ w: Math.round(r.width), h: Math.round(r.height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Desktop: lay the page out 1280px wide and shrink it to fit. Phone: a 390px screen, centered.
  const narrow = size.w > 0 && size.w < 520;
  const shown: Device = narrow ? "phone" : device;

  // The layout reflows when the device changes, so find the edited part again.
  useEffect(() => {
    const t = setTimeout(() => {
      if (ready.current && region.current) post({ type: "focus", region: region.current, flash: false, scroll: true });
    }, 250);
    return () => clearTimeout(t);
  }, [shown]);

  let wrapStyle: React.CSSProperties = { visibility: "hidden" };
  if (size.w > 0 && size.h > 0) {
    if (shown === "desktop") {
      const scale = Math.min(1, size.w / DESKTOP_W);
      const w = size.w / scale;
      wrapStyle = { width: w, height: size.h / scale, transform: `scale(${scale})` };
    } else {
      const scale = Math.min(1, (size.h - 24) / PHONE_H, (size.w - 24) / PHONE_W);
      const h = Math.min(PHONE_H, (size.h - 24) / scale);
      wrapStyle = { width: PHONE_W, height: h, left: Math.max(0, (size.w - PHONE_W * scale) / 2), transform: `scale(${scale})` };
    }
  }

  const loading = loadedSrc !== src;

  return (
    <aside className={c.preview} aria-label="Live preview">
      <div className={c.pvBar}>
        <span className={c.pvLabel}>Preview</span>
        <div className={c.pvTabs} role="tablist" aria-label="Page to preview">
          {pages.map((p) => (
            <button key={p.path} type="button" role="tab" aria-selected={p.path === page} className={`${c.pvTab} ${p.path === page ? c.pvTabOn : ""}`} onClick={() => onPage(p.path)}>
              {p.label}
            </button>
          ))}
        </div>
        <div className={c.pvTools}>
          {narrow ? null : (
            <>
              <button type="button" className={`${c.pvTab} ${device === "desktop" ? c.pvTabOn : ""}`} aria-pressed={device === "desktop"} onClick={() => onDevice("desktop")} title="How it looks on a computer">
                <Icon name="monitor" size={16} label="Computer" />
              </button>
              <button type="button" className={`${c.pvTab} ${device === "phone" ? c.pvTabOn : ""}`} aria-pressed={device === "phone"} onClick={() => onDevice("phone")} title="How it looks on a phone">
                <Icon name="mobile" size={16} label="Phone" />
              </button>
            </>
          )}
          <a href={src} target="_blank" rel="noopener noreferrer" className={`${a.btn} ${a.btnSm} ${a.btnGhost}`} title="Open this preview full size in a new tab">
            <Icon name="external" size={15} /> Full size
          </a>
        </div>
      </div>
      {note}
      <div className={c.pvStage} ref={stage}>
        <div className={`${c.pvFrameWrap} ${shown === "phone" ? c.pvPhone : ""}`} style={wrapStyle}>
          <iframe ref={frame} className={c.pvFrame} src={src} title={title} onLoad={() => post({ type: "hello" })} />
        </div>
        {loading ? <div className={c.pvLoading}>Loading preview…</div> : null}
      </div>
      <div className={c.pvFoot}>
        <span>Click any part of the page to edit it. Buttons and forms are switched off here.</span>
      </div>
    </aside>
  );
}
