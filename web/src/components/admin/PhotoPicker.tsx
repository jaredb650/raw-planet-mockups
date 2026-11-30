"use client";

import { useRef, useState } from "react";
import { djPhotos, hostPhotos, meditationStills, productionPhotos } from "@/content/media";
import { isSafePhotoSrc } from "@/lib/experience-meta";
import type { EditablePhoto } from "@/lib/site-content";
import { DeviceFocalEditor } from "./DeviceFocalEditor";
import a from "./admin.module.css";
import e from "./exp.module.css";
import c from "./content.module.css";

const MAX_DIMENSION = 1400;

export const STUDIO_PHOTO_GROUPS: {
  group: string;
  items: { src: string; alt: string; width: number; height: number }[];
}[] = [
  { group: "Host & co-hosts", items: hostPhotos.map((p) => ({ src: p.src, alt: p.alt, width: p.width, height: p.height })) },
  { group: "Production studio", items: productionPhotos.map((p) => ({ src: p.src, alt: p.alt, width: p.width, height: p.height })) },
  { group: "DJ studio", items: djPhotos.map((p) => ({ src: p.src, alt: p.alt, width: p.width, height: p.height })) },
  { group: "Sound meditation", items: meditationStills.map((p) => ({ src: p.src, alt: p.alt, width: p.width, height: p.height })) },
];

export async function compressImageFile(file: File): Promise<{ src: string; width: number; height: number }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not read image file."));
      el.src = objectUrl;
    });
    const ratio = Math.min(1, MAX_DIMENSION / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || 1200) * ratio));
    const height = Math.max(1, Math.round((img.naturalHeight || 800) * ratio));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Browser canvas unavailable.");
    ctx.drawImage(img, 0, 0, width, height);

    let dataUrl = canvas.toDataURL("image/jpeg", 0.82);
    if (dataUrl.length > 480_000) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.68);
    }
    if (dataUrl.length > 700_000) {
      throw new Error(`${file.name} is still too large after compression. Try a smaller image or paste an image URL.`);
    }
    return { src: dataUrl, width, height };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function altFromFilename(name: string): string {
  return name
    .replace(/\.[^.]+$/, "")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

/** Carries crop focus over when the photo itself is swapped. */
function keepFocus(value: EditablePhoto | null): Pick<EditablePhoto, "objectPosition" | "mobileObjectPosition"> {
  return {
    ...(value?.objectPosition ? { objectPosition: value.objectPosition } : {}),
    ...(value?.mobileObjectPosition ? { mobileObjectPosition: value.mobileObjectPosition } : {}),
  };
}

const FOCAL_PRESETS: { label: string; value: string }[] = [
  { label: "Center (default)", value: "" },
  { label: "Top center (good for portraits)", value: "50% 20%" },
  { label: "Left-of-center", value: "28% 50%" },
  { label: "Right-of-center", value: "72% 50%" },
  { label: "Upper left", value: "28% 30%" },
  { label: "Upper right", value: "70% 25%" },
  { label: "Bottom center", value: "50% 80%" },
];

export function SinglePhotoPicker({
  label,
  hint,
  value,
  onChange,
  allowRemove = false,
  compact = false,
  portrait = false,
  showFocal = true,
  deviceFocal,
  inputName,
}: {
  label: string;
  hint?: string;
  value: EditablePhoto | null;
  onChange: (next: EditablePhoto | null) => void;
  allowRemove?: boolean;
  compact?: boolean;
  portrait?: boolean;
  showFocal?: boolean;
  /** Replace the preset dropdown with click-to-set desktop + phone focus; `fallback` is the site's default position. */
  deviceFocal?: { fallback: string };
  /** Optional hidden input name to serialize as JSON inside a form */
  inputName?: string;
}) {
  const [urlInput, setUrlInput] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleFile(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    setErr(null);
    if (!file.type.startsWith("image/")) {
      setErr(`${file.name} is not an image file.`);
      return;
    }
    setUploading(true);
    try {
      const compressed = await compressImageFile(file);
      onChange({
        src: compressed.src,
        alt: value?.alt || altFromFilename(file.name) || label,
        ...keepFocus(value),
      });
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Could not process image.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function applyUrl() {
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    if (!isSafePhotoSrc(trimmed)) {
      setErr("Enter a valid https:// image link or /media/… path.");
      return;
    }
    setErr(null);
    onChange({
      src: trimmed,
      alt: value?.alt || label,
      ...keepFocus(value),
    });
    setUrlInput("");
  }

  const focalValue = value?.objectPosition ?? "";
  const isCustomFocal = Boolean(focalValue) && !FOCAL_PRESETS.some((p) => p.value === focalValue);

  return (
    <div className={a.field}>
      {inputName && <input type="hidden" name={inputName} value={JSON.stringify(value)} />}
      <span className={a.label}>{label}</span>
      {hint && <span className={a.hint}>{hint}</span>}

      <div className={`${c.photoBox} ${compact ? c.photoBoxCompact : ""}`}>
        <div className={`${c.photoPreview} ${portrait ? c.photoPreviewPortrait : ""}`}>
          {value?.src ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={value.src}
              alt={value.alt}
              style={value.objectPosition ? { objectPosition: value.objectPosition } : undefined}
            />
          ) : (
            <div className={c.photoEmpty}>No photo selected</div>
          )}
        </div>

        <div className={c.photoMeta}>
          <div className={e.addBar} style={{ marginTop: 0 }}>
            <label className={`${a.btn} ${a.btnSm}`} style={{ cursor: "pointer" }}>
              {uploading ? "Processing…" : value ? "Upload new photo" : "Upload photo"}
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                disabled={uploading}
                style={{ display: "none" }}
                onChange={(ev) => void handleFile(ev.target.files)}
              />
            </label>
            <input
              type="url"
              className={`${a.input} ${a.inputSm}`}
              style={{ flex: "1 1 160px" }}
              placeholder="Or paste image URL (https://…)"
              value={urlInput}
              onChange={(ev) => setUrlInput(ev.target.value)}
              onKeyDown={(ev) => {
                if (ev.key === "Enter") {
                  ev.preventDefault();
                  applyUrl();
                }
              }}
            />
            <button type="button" className={`${a.btn} ${a.btnSm}`} onClick={applyUrl}>
              Use URL
            </button>
            {allowRemove && value && (
              <button type="button" className={`${a.btn} ${a.btnSm} ${a.btnGhost}`} onClick={() => onChange(null)}>
                Remove
              </button>
            )}
          </div>

          {value && (
            <div className={a.formRow} style={{ ["--cols" as string]: showFocal && !deviceFocal ? 2 : 1, gap: 8 }}>
              <input
                type="text"
                className={`${a.input} ${a.inputSm}`}
                value={value.alt}
                placeholder="Photo description (alt text for accessibility)"
                aria-label={`${label} description`}
                onChange={(ev) => onChange({ ...value, alt: ev.target.value })}
              />
              {showFocal && !deviceFocal && (
                <select
                  className={`${a.select} ${a.inputSm}`}
                  value={isCustomFocal ? "__custom__" : focalValue}
                  aria-label={`${label} crop focus`}
                  onChange={(ev) => {
                    const nextPos = ev.target.value;
                    if (nextPos === "__custom__") return;
                    onChange({ ...value, objectPosition: nextPos || undefined });
                  }}
                >
                  {FOCAL_PRESETS.map((fp) => (
                    <option key={fp.label} value={fp.value}>
                      Crop focus: {fp.label}
                    </option>
                  ))}
                  {isCustomFocal && <option value="__custom__">Crop focus: Custom ({focalValue})</option>}
                </select>
              )}
            </div>
          )}

          {err && (
            <p className={a.small} style={{ color: "var(--danger)" }}>
              {err}
            </p>
          )}

          <details className={a.disclosure}>
            <summary style={{ padding: "8px 10px", fontSize: 13 }}>Pick from studio photo library</summary>
            <div className={a.disclosureBody} style={{ padding: "8px 10px 12px" }}>
              {STUDIO_PHOTO_GROUPS.map((grp) => (
                <div key={grp.group} style={{ marginBottom: 10 }}>
                  <p className={`${a.small} ${a.muted}`} style={{ margin: "0 0 6px", fontWeight: 600 }}>
                    {grp.group}
                  </p>
                  <div className={e.libGrid}>
                    {grp.items.map((item) => {
                      const active = value?.src === item.src;
                      return (
                        <button
                          key={item.src}
                          type="button"
                          className={`${e.libBtn} ${active ? e.libBtnActive : ""}`}
                          onClick={() => {
                            setErr(null);
                            onChange({
                              src: item.src,
                              alt: item.alt,
                              ...keepFocus(value),
                            });
                          }}
                          title={item.alt}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={item.src} alt={item.alt} loading="lazy" />
                          {active && <span className={e.libCheck}>✓</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </details>
        </div>
      </div>
      {deviceFocal && value && <DeviceFocalEditor value={value} onChange={onChange} fallback={deviceFocal.fallback} />}
    </div>
  );
}
