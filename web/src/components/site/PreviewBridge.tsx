"use client";

/**
 * Only rendered when the signed-in owner views a public page through the
 * editor's preview. It lets the editor (the parent window) talk to the page:
 *
 *   editor → page   hello              "are you there?" (answered with ready)
 *                   refresh            re-fetch the page with the latest draft
 *                   focus {region}     scroll to and outline the part being edited
 *   page → editor   ready {path}       the page (re)loaded
 *                   select {region}    the owner clicked a part of the page
 *                   navigate {path}    the owner clicked a link to another page
 *
 * Links and forms are switched off so a preview can never book, pay or send.
 * Opened in its own tab, it shows a banner instead and keeps links inside the preview.
 */
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { PREVIEW_PARAM as PARAM } from "@/lib/cms/preview";

const CSS = `
[data-cms] { cursor: pointer; }
[data-cms]:hover { outline: 2px dashed #1f1c24; outline-offset: -2px; box-shadow: inset 0 0 0 4px rgba(255, 255, 255, 0.85); }
[data-cms].rp-cms-active { outline: 3px solid #1f1c24; outline-offset: -3px; box-shadow: inset 0 0 0 6px #fff; }
[data-cms].rp-cms-flash { animation: rp-cms-flash 900ms ease-out 1; }
@keyframes rp-cms-flash {
  0% { box-shadow: inset 0 0 0 6px #fff, inset 0 0 0 9999px rgba(255, 255, 255, 0.35); }
  100% { box-shadow: inset 0 0 0 6px #fff, inset 0 0 0 9999px rgba(255, 255, 255, 0); }
}
@media (prefers-reduced-motion: reduce) { [data-cms].rp-cms-flash { animation: none; } }
`;

function findRegion(region: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-cms="${CSS_ESCAPE(region)}"]`);
}

const CSS_ESCAPE = (s: string) => s.replace(/["\\]/g, "\\$&");

export function PreviewBridge({ kind }: { kind: "draft" | "version" }) {
  const router = useRouter();
  const [standalone, setStandalone] = useState(false);

  useEffect(() => {
    const embedded = window.parent !== window;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- only knowable in the browser
    setStandalone(!embedded);
    const previewValue = new URLSearchParams(location.search).get(PARAM) ?? "draft";
    let active: string | null = null;

    const post = (msg: Record<string, unknown>) => {
      if (embedded) window.parent.postMessage({ source: "rp-preview", ...msg }, location.origin);
    };

    const markActive = () => {
      document.querySelectorAll(".rp-cms-active").forEach((el) => {
        if (el.getAttribute("data-cms") !== active) el.classList.remove("rp-cms-active");
      });
      if (!active) return null;
      const el = findRegion(active);
      el?.classList.add("rp-cms-active");
      return el;
    };

    const focusRegion = (region: string | null, opts: { scroll?: boolean; flash?: boolean }) => {
      active = region;
      const el = markActive();
      if (!el) return;
      if (opts.scroll) {
        const r = el.getBoundingClientRect();
        const vh = window.innerHeight;
        const comfortablyVisible = r.top >= 0 && r.top < vh * 0.55;
        if (!comfortablyVisible) {
          const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          window.scrollTo({ top: Math.max(0, window.scrollY + r.top - 96), behavior: reduce ? "auto" : "smooth" });
        }
      }
      if (opts.flash) {
        el.classList.remove("rp-cms-flash");
        void el.offsetWidth;
        el.classList.add("rp-cms-flash");
      }
    };

    const onMessage = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.data?.source !== "rp-editor") return;
      // The editor may start listening after this page has loaded, so it asks again.
      if (e.data.type === "hello") post({ type: "ready", path: location.pathname });
      if (e.data.type === "refresh") router.refresh();
      if (e.data.type === "focus") focusRegion(typeof e.data.region === "string" ? e.data.region : null, { scroll: e.data.scroll !== false, flash: Boolean(e.data.flash) });
    };

    const onClick = (e: MouseEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      if (!target) return;
      const link = target.closest<HTMLAnchorElement>("a[href]");
      if (link) {
        const url = new URL(link.href, location.href);
        const samePage = url.origin === location.origin && url.pathname === location.pathname;
        if (embedded) {
          if (!(samePage && url.hash)) {
            e.preventDefault();
            e.stopPropagation();
            if (url.origin === location.origin && !samePage) post({ type: "navigate", path: url.pathname });
          }
        } else if (url.origin === location.origin && !url.searchParams.has(PARAM) && !url.pathname.startsWith("/admin")) {
          // Own tab: keep browsing inside the preview.
          url.searchParams.set(PARAM, previewValue);
          link.href = url.toString();
          link.removeAttribute("target");
        }
      }
      if (embedded) {
        const region = target.closest("[data-cms]")?.getAttribute("data-cms");
        if (region) post({ type: "select", region });
      }
    };

    const onSubmit = (e: Event) => {
      e.preventDefault();
      e.stopImmediatePropagation();
    };

    // Content is re-rendered after each refresh, so keep the outline on the right element.
    let raf = 0;
    const observer = new MutationObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(markActive);
    });
    observer.observe(document.body, { childList: true, subtree: true });

    const style = document.createElement("style");
    style.textContent = embedded ? CSS : "";
    document.head.appendChild(style);

    window.addEventListener("message", onMessage);
    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    post({ type: "ready", path: location.pathname });

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      style.remove();
      window.removeEventListener("message", onMessage);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
    };
  }, [router]);

  if (!standalone) return null;
  return (
    <div
      role="status"
      style={{
        position: "fixed",
        left: 12,
        right: 12,
        bottom: 12,
        zIndex: 1000,
        display: "flex",
        gap: 12,
        alignItems: "center",
        justifyContent: "space-between",
        flexWrap: "wrap",
        padding: "10px 14px",
        borderRadius: 12,
        background: "#1f1c24",
        color: "#fff",
        font: "500 14px/1.4 system-ui, sans-serif",
        boxShadow: "0 8px 30px rgba(0,0,0,0.35)",
      }}
    >
      <span>
        <strong>Preview.</strong>{" "}
        {kind === "version"
          ? "This is an earlier version from your history. Visitors still see the live site."
          : "This includes your unpublished changes. Visitors still see the live site until you publish."}{" "}
        Buttons and forms are switched off here.
      </span>
      <button
        type="button"
        onClick={() => window.close()}
        style={{ padding: "6px 12px", borderRadius: 8, border: "1px solid rgba(255,255,255,0.4)", background: "transparent", color: "#fff", font: "inherit", cursor: "pointer" }}
      >
        Close preview
      </button>
    </div>
  );
}
