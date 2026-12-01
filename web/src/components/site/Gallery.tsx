"use client";

import Image from "next/image";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { isLocalAsset } from "@/lib/experience-meta";
import type { Photo } from "./media";
import styles from "./Gallery.module.css";

type View = "grid" | "photo";

function Pic({ photo, alt = "", sizes, className, eager = false }: { photo: Photo; alt?: string; sizes: string; className: string; eager?: boolean }) {
  return isLocalAsset(photo.src) ? (
    <Image src={photo.src} alt={alt} fill sizes={sizes} preload={eager} className={className} />
  ) : (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={photo.src} alt={alt} className={className} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} loading={eager ? "eager" : "lazy"} />
  );
}

/**
 * Listing-style photo mosaic (1 large + 4 small on desktop, swipeable strip on
 * mobile) that opens a full-screen gallery built on <dialog>.
 *
 * The gallery has two levels: a grid of every photo, and one photo shown large
 * (arrows, swipe, click to zoom). Each level is a browser history entry, so the
 * phone's back gesture steps out of the gallery instead of leaving the page.
 */
export function Gallery({ photos, title }: { photos: Photo[]; title: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeGridRef = useRef<HTMLButtonElement>(null);
  const closePhotoRef = useRef<HTMLButtonElement>(null);
  const thumbRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const zoomWrapRef = useRef<HTMLDivElement>(null);
  const zoomAt = useRef<{ x: number; y: number } | null>(null);
  const touchX = useRef<number | null>(null);
  /** History entries this gallery has added (0 closed, 1 grid or photo, 2 photo opened from the grid). */
  const depth = useRef(0);
  /** Back navigations we started ourselves, so the popstate they cause is not handled twice. */
  const ownPops = useRef(0);

  const [view, setView] = useState<View | null>(null);
  const [index, setIndex] = useState(0);
  const [zoomed, setZoomed] = useState(false);

  const shown = photos.slice(0, 5);
  const count = photos.length;

  const enter = (next: View, i: number) => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    window.history.pushState({ rawGallery: depth.current + 1 }, "");
    depth.current += 1;
    setIndex(i);
    setZoomed(false);
    setView(next);
    if (!dlg.open) dlg.showModal();
  };

  /** Show whatever the current depth means: nothing, or the grid. */
  const settle = useCallback(() => {
    if (depth.current === 0) dialogRef.current?.close();
    else {
      setZoomed(false);
      setView("grid");
    }
  }, []);

  /** One level out: photo to grid, grid (or a photo opened straight from the page) to the page. */
  const back = useCallback(() => {
    if (depth.current === 0) {
      dialogRef.current?.close();
      return;
    }
    depth.current -= 1;
    ownPops.current += 1;
    window.history.back();
    settle();
  }, [settle]);

  const toGrid = () => {
    if (depth.current > 1) back();
    else {
      setZoomed(false);
      setView("grid");
    }
  };

  const step = useCallback(
    (d: number) => {
      setZoomed(false);
      setIndex((i) => (i + d + count) % count);
    },
    [count],
  );

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    const onPop = () => {
      if (ownPops.current > 0) {
        ownPops.current -= 1;
        return;
      }
      if (depth.current === 0) return;
      depth.current -= 1;
      settle();
    };
    const onCancel = (e: Event) => {
      e.preventDefault();
      back();
    };
    const onClose = () => {
      setView(null);
      setZoomed(false);
      if (depth.current > 0) {
        const n = depth.current;
        depth.current = 0;
        ownPops.current += 1;
        window.history.go(-n);
      }
    };
    window.addEventListener("popstate", onPop);
    dlg.addEventListener("cancel", onCancel);
    dlg.addEventListener("close", onClose);
    return () => {
      window.removeEventListener("popstate", onPop);
      dlg.removeEventListener("cancel", onCancel);
      dlg.removeEventListener("close", onClose);
    };
  }, [back, settle]);

  // The page behind must not scroll while the gallery is open.
  const isOpen = view !== null;
  useEffect(() => {
    if (!isOpen) return;
    const root = document.documentElement;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = "";
    };
  }, [isOpen]);

  useEffect(() => {
    if (view !== "photo") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view, step]);

  // Move focus with the view. Coming back to the grid lands on the photo you were just looking at.
  const indexRef = useRef(0);
  const lastView = useRef<View | null>(null);
  useEffect(() => {
    indexRef.current = index;
  }, [index]);
  useEffect(() => {
    if (view === "photo") closePhotoRef.current?.focus();
    else if (view === "grid") {
      const thumb = lastView.current === "photo" ? thumbRefs.current[indexRef.current] : null;
      if (thumb) {
        thumb.scrollIntoView({ block: "center" });
        thumb.focus({ preventScroll: true });
      } else closeGridRef.current?.focus();
    }
    lastView.current = view;
  }, [view]);

  // Zooming in keeps the spot that was clicked under the pointer.
  useLayoutEffect(() => {
    const wrap = zoomWrapRef.current;
    if (!wrap || !zoomed) return;
    const at = zoomAt.current ?? { x: wrap.clientWidth / 2, y: wrap.clientHeight / 2 };
    wrap.scrollLeft = at.x;
    wrap.scrollTop = at.y;
  }, [zoomed]);

  const zoomFromClick = (e: MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    zoomAt.current = { x: e.clientX - r.left, y: e.clientY - r.top };
    setZoomed((z) => !z);
  };
  const zoomFromButton = () => {
    zoomAt.current = null;
    setZoomed((z) => !z);
  };

  if (!photos.length) return null;
  const current = photos[index] ?? photos[0];

  return (
    <div className={styles.gallery}>
      <ul className={styles.grid} data-count={Math.min(shown.length, 5)} aria-label={`${title} photos`}>
        {shown.map((p, i) => (
          <li key={`${p.src.slice(0, 64)}-${i}`} className={styles.tile}>
            <button type="button" className={styles.tileBtn} onClick={() => enter("photo", i)} aria-label={`Open photo ${i + 1} of ${count}: ${p.alt}`}>
              <Pic photo={p} sizes={i === 0 ? "(max-width: 760px) 86vw, 600px" : "(max-width: 760px) 86vw, 300px"} className={styles.img} eager={i === 0} />
            </button>
          </li>
        ))}
      </ul>
      {count > 1 ? (
        <button type="button" className={`btn btn--sm ${styles.all}`} onClick={() => enter("grid", 0)}>
          <GridIcon />
          Show all {count} photos
        </button>
      ) : null}

      <dialog ref={dialogRef} className={styles.lightbox} aria-label={`${title} photos`}>
        {view ? (
          <>
            {/* Kept in place (only hidden) behind a photo, so the grid keeps its scroll position. */}
            <div className={styles.gv} data-hidden={view === "photo" || undefined} inert={view === "photo"}>
              <div className={styles.bar}>
                <span className={styles.barTitle}>
                  {title} <span className={styles.barCount}>· {count} photos</span>
                </span>
                <button type="button" ref={closeGridRef} className={styles.pill} onClick={back}>
                  <CloseIcon />
                  Close
                </button>
              </div>
              <ul className={styles.gvList}>
                {photos.map((p, i) => (
                  <li key={`${p.src.slice(0, 64)}-${i}`} className={styles.gvItem}>
                    <button
                      type="button"
                      ref={(el) => {
                        thumbRefs.current[i] = el;
                      }}
                      className={styles.gvBtn}
                      onClick={() => enter("photo", i)}
                      aria-label={`Enlarge photo ${i + 1} of ${count}: ${p.alt}`}
                    >
                      <Pic photo={p} sizes="(max-width: 760px) 100vw, 1040px" className={styles.img} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {view === "photo" ? (
              <div
                className={styles.pv}
                onTouchStart={(e) => (touchX.current = zoomed ? null : e.touches[0].clientX)}
                onTouchEnd={(e) => {
                  if (touchX.current === null) return;
                  const dx = e.changedTouches[0].clientX - touchX.current;
                  touchX.current = null;
                  if (count > 1 && Math.abs(dx) > 50) step(dx < 0 ? 1 : -1);
                }}
              >
                <div className={styles.bar}>
                  {count > 1 ? (
                    <button type="button" className={styles.pill} onClick={toGrid}>
                      <GridIcon />
                      All photos
                    </button>
                  ) : (
                    <span />
                  )}
                  <span className={`tabular ${styles.counter}`} aria-live="polite">
                    {index + 1} / {count}
                  </span>
                  <span className={styles.barEnd}>
                    <button type="button" className={styles.round} onClick={zoomFromButton}>
                      <span className="sr-only">{zoomed ? "Zoom out" : "Zoom in"}</span>
                      <ZoomIcon out={zoomed} />
                    </button>
                    <button type="button" ref={closePhotoRef} className={styles.round} onClick={back}>
                      <span className="sr-only">Close photo</span>
                      <CloseIcon />
                    </button>
                  </span>
                </div>
                <figure className={styles.figure}>
                  <div ref={zoomWrapRef} className={styles.zoomWrap} data-zoomed={zoomed || undefined} onClick={zoomFromClick}>
                    <div className={styles.stage}>
                      <Pic key={current.src} photo={current} alt={current.alt} sizes={zoomed ? "200vw" : "100vw"} className={styles.lbImg} eager />
                    </div>
                  </div>
                  <figcaption className={styles.caption}>{current.alt}</figcaption>
                </figure>
                {count > 1 ? (
                  <>
                    <button type="button" className={`${styles.round} ${styles.nav} ${styles.prev}`} onClick={() => step(-1)}>
                      <span className="sr-only">Previous photo</span>
                      <ArrowIcon />
                    </button>
                    <button type="button" className={`${styles.round} ${styles.nav} ${styles.next}`} onClick={() => step(1)}>
                      <span className="sr-only">Next photo</span>
                      <ArrowIcon flip />
                    </button>
                  </>
                ) : null}
              </div>
            ) : null}
          </>
        ) : null}
      </dialog>
    </div>
  );
}

function GridIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <g fill="currentColor">
        <rect x="1" y="1" width="6" height="6" rx="1.5" />
        <rect x="9" y="1" width="6" height="6" rx="1.5" />
        <rect x="1" y="9" width="6" height="6" rx="1.5" />
        <rect x="9" y="9" width="6" height="6" rx="1.5" />
      </g>
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M3 3l10 10M13 3L3 13" />
    </svg>
  );
}

function ArrowIcon({ flip = false }: { flip?: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={flip ? { transform: "scaleX(-1)" } : undefined}>
      <path d="M10 3L5 8l5 5" />
    </svg>
  );
}

function ZoomIcon({ out }: { out: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="7.5" cy="7.5" r="5.5" />
      <path d={out ? "M12 12l4.5 4.5M5 7.5h5" : "M12 12l4.5 4.5M5 7.5h5M7.5 5v5"} />
    </svg>
  );
}
