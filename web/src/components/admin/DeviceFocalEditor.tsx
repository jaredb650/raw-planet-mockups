"use client";

import { useState, type KeyboardEvent, type MouseEvent } from "react";
import { formatFocalPoint, parseFocalPoint, type EditablePhoto } from "@/lib/site-content";
import a from "./admin.module.css";
import c from "./content.module.css";

type Device = "desktop" | "mobile";

/** Frame shapes of the live home hero (measured at 1440×900 and 390×844 viewports). */
const FRAMES: Record<Device, { label: string; aspect: string }> = {
  desktop: { label: "Desktop & tablet", aspect: "1440 / 778" },
  mobile: { label: "Phone", aspect: "390 / 660" },
};

/**
 * Click-to-set crop focus with separate desktop and phone points, plus live
 * previews cropped to each device's hero shape.
 */
export function DeviceFocalEditor({
  value,
  onChange,
  fallback,
}: {
  value: EditablePhoto;
  onChange: (next: EditablePhoto) => void;
  /** What the site uses when no desktop focus is stored. */
  fallback: string;
}) {
  const [device, setDevice] = useState<Device>("desktop");
  const desktopPos = value.objectPosition || fallback;
  const mobilePos = value.mobileObjectPosition || desktopPos;
  const points = { desktop: parseFocalPoint(desktopPos), mobile: parseFocalPoint(mobilePos) };
  const active = points[device];

  function setPoint(x: number, y: number) {
    const pos = formatFocalPoint(x, y);
    onChange(device === "desktop" ? { ...value, objectPosition: pos } : { ...value, mobileObjectPosition: pos });
  }

  function handleClick(ev: MouseEvent<HTMLButtonElement>) {
    if (ev.detail === 0) return; // keyboard "click": arrows handle keyboard use
    const rect = ev.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    setPoint(((ev.clientX - rect.left) / rect.width) * 100, ((ev.clientY - rect.top) / rect.height) * 100);
  }

  function handleKey(ev: KeyboardEvent<HTMLButtonElement>) {
    const step = ev.shiftKey ? 10 : 2;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = moves[ev.key];
    if (!move) return;
    ev.preventDefault();
    setPoint(active.x + move[0], active.y + move[1]);
  }

  function reset() {
    if (device === "desktop") onChange({ ...value, objectPosition: fallback });
    else onChange({ ...value, mobileObjectPosition: undefined });
  }

  const mobileMatches = !value.mobileObjectPosition;

  return (
    <div className={c.focal}>
      <div className={c.focalHead}>
        <div className={c.focalTabs} role="group" aria-label="Crop focus for">
          {(Object.keys(FRAMES) as Device[]).map((d) => (
            <button
              key={d}
              type="button"
              className={`${a.btn} ${a.btnSm} ${device === d ? a.btnPrimary : ""}`}
              aria-pressed={device === d}
              onClick={() => setDevice(d)}
            >
              {FRAMES[d].label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={`${a.btn} ${a.btnSm} ${a.btnGhost}`}
          onClick={reset}
          disabled={device === "mobile" && mobileMatches}
        >
          {device === "desktop" ? "Reset focus" : "Match desktop"}
        </button>
      </div>

      <p className={`${a.small} ${a.muted}`} style={{ margin: 0 }}>
        Click the photo on what should stay in view on <strong>{FRAMES[device].label.toLowerCase()}</strong>
        {device === "mobile" && mobileMatches ? " (currently follows desktop)" : ""}. Arrow keys nudge it.
      </p>

      <div className={c.focalBody}>
        <button
          type="button"
          className={c.focalPick}
          onClick={handleClick}
          onKeyDown={handleKey}
          aria-label={`${FRAMES[device].label} crop focus: ${Math.round(active.x)}% across, ${Math.round(active.y)}% down. Click the photo or use arrow keys to move it.`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value.src} alt="" draggable={false} />
          {(Object.keys(FRAMES) as Device[]).map((d) => (
            <span
              key={d}
              aria-hidden="true"
              className={`${c.focalDot} ${d === device ? c.focalDotActive : ""}`}
              style={{ left: `${points[d].x}%`, top: `${points[d].y}%` }}
            >
              {d === "desktop" ? "D" : "P"}
            </span>
          ))}
        </button>

        <div className={c.focalPreviews}>
          {(Object.keys(FRAMES) as Device[]).map((d) => (
            <button
              key={d}
              type="button"
              className={`${c.focalFrame} ${d === "mobile" ? c.focalFramePhone : ""} ${d === device ? c.focalFrameActive : ""}`}
              style={{ aspectRatio: FRAMES[d].aspect }}
              onClick={() => setDevice(d)}
              aria-label={`Edit ${FRAMES[d].label.toLowerCase()} crop`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={value.src} alt="" style={{ objectPosition: d === "desktop" ? desktopPos : mobilePos }} />
              <span className={c.focalFrameLabel}>{FRAMES[d].label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
