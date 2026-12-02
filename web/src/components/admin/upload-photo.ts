"use client";

/**
 * Client-side admin photo uploader.
 *
 * Pre-shrinks very large camera files (> 3.2 MB) in the browser so they always
 * fit comfortably inside Vercel's 4.5 MB serverless request limit, then uploads
 * to POST /api/admin/upload which converts to WebP and stores in Cloudflare R2.
 */
const MAX_DIMENSION = 1600;
const PRESHRINK_THRESHOLD_BYTES = 3_200_000;

async function preshrinkIfLarge(file: File): Promise<File> {
  if (file.size <= PRESHRINK_THRESHOLD_BYTES) return file;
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
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
    if (!blob) return file;
    const baseName = file.name.replace(/\.[^.]+$/, "") || "photo";
    return new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function uploadPhotoFile(file: File): Promise<{ src: string; width: number; height: number }> {
  const ready = await preshrinkIfLarge(file);
  const body = new FormData();
  body.append("file", ready);

  const res = await fetch("/api/admin/upload", {
    method: "POST",
    body,
    credentials: "same-origin",
  });
  const data = (await res.json().catch(() => null)) as
    | { ok?: boolean; url?: string; width?: number; height?: number; error?: string }
    | null;

  if (!res.ok || !data?.ok || !data.url) {
    throw new Error(data?.error || `Upload failed (HTTP ${res.status}).`);
  }
  return {
    src: data.url,
    width: data.width ?? 1200,
    height: data.height ?? 800,
  };
}
