"use client";

import { useRef, useState } from "react";
import { uploadPhotoFile } from "./upload-photo";
import a from "./admin.module.css";

/** Text input for an image URL paired with a direct Upload button (uploads to Cloudflare R2). */
export function ImageUrlInput({
  id,
  name,
  defaultValue = "",
  placeholder = "/media/… or https://",
}: {
  id: string;
  name: string;
  defaultValue?: string;
  placeholder?: string;
}) {
  const [value, setValue] = useState(defaultValue);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function onPick(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    setErr(null);
    if (!file.type.startsWith("image/")) {
      setErr(`${file.name} is not an image file.`);
      return;
    }
    setUploading(true);
    try {
      const uploaded = await uploadPhotoFile(file);
      setValue(uploaded.src);
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Could not upload image.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div>
      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
        <input
          id={id}
          name={name}
          className={a.input}
          value={value}
          onChange={(ev) => setValue(ev.target.value)}
          placeholder={placeholder}
          style={{ flex: 1, minWidth: 0 }}
        />
        <label className={`${a.btn} ${a.btnSm}`} style={{ cursor: "pointer", whiteSpace: "nowrap" }}>
          {uploading ? "Uploading…" : "Upload"}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            disabled={uploading}
            style={{ display: "none" }}
            onChange={(ev) => void onPick(ev.target.files)}
          />
        </label>
      </div>
      {err && (
        <p className={a.small} style={{ color: "var(--a-bad)", margin: "4px 0 0" }}>
          {err}
        </p>
      )}
    </div>
  );
}
