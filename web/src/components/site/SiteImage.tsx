import Image from "next/image";
import type { CSSProperties } from "react";
import { isLocalAsset } from "@/lib/experience-meta";

/**
 * Renders a fill-mode photo that works seamlessly for local /media/* assets
 * (via Next.js Image optimization) as well as admin-uploaded data: URLs and
 * external https:// image URLs.
 */
export function SiteImage({
  src,
  alt,
  sizes,
  className,
  style,
  preload,
}: {
  src: string;
  alt: string;
  sizes: string;
  className?: string;
  style?: CSSProperties;
  preload?: boolean;
}) {
  if (isLocalAsset(src)) {
    return <Image src={src} alt={alt} fill preload={preload} sizes={sizes} className={className} style={style} />;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      className={className}
      loading={preload ? "eager" : "lazy"}
      style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", ...style }}
    />
  );
}
