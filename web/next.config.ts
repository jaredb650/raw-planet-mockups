import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Classic dynamic rendering model (no Cache Components): booking data is
  // read per-request from Postgres, and marketing pages opt into caching
  // explicitly where it helps.
  serverExternalPackages: ["@electric-sql/pglite"],
  // Share cards (src/lib/share-card.tsx) read their fonts and logo from disk at request time.
  outputFileTracingIncludes: { "/og/**": ["./src/assets/share/*"] },
  experimental: {
    serverActions: {
      bodySizeLimit: "8mb",
    },
  },
  images: {
    formats: ["image/avif", "image/webp"],
    deviceSizes: [640, 828, 1080, 1280, 1600, 2048],
    remotePatterns: [
      { protocol: "https", hostname: "**.r2.dev" },
      ...(process.env.R2_PUBLIC_URL
        ? (() => {
            try {
              const u = new URL(process.env.R2_PUBLIC_URL);
              return [{ protocol: u.protocol.replace(":", "") as "https" | "http", hostname: u.hostname }];
            } catch {
              return [];
            }
          })()
        : []),
    ],
  },
  poweredByHeader: false,
  async headers() {
    const csp = (frameAncestors: "'none'" | "'self'") =>
      [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com",
        "style-src 'self' 'unsafe-inline'",
        "font-src 'self'",
        "img-src 'self' data: blob: https:",
        "media-src 'self' https:",
        "frame-src 'self' https://challenges.cloudflare.com https://www.youtube-nocookie.com https://player.vimeo.com",
        "connect-src 'self' https://challenges.cloudflare.com",
        "base-uri 'self'",
        "object-src 'none'",
        `frame-ancestors ${frameAncestors}`,
        "form-action 'self' https://checkout.stripe.com",
      ].join("; ");
    const baseSecurity = [
      { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(self), browsing-topics=()" },
      { key: "Content-Security-Policy", value: csp("'none'") },
    ];
    // Admin → Website & legal shows the public page in a same-origin frame while editing.
    // Only this site may frame it, and only on URLs carrying the preview parameter.
    const editorPreviewFraming = [
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "Content-Security-Policy", value: csp("'self'") },
      { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
      { key: "Cache-Control", value: "no-store, max-age=0" },
    ];
    const privateTokenHeaders = [
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
    ];
    const adminIframeOverride = [
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      {
        key: "Content-Security-Policy",
        value: "sandbox; default-src 'none'; img-src * data:; style-src 'unsafe-inline' *; font-src *; frame-ancestors 'self'",
      },
    ];
    return [
      { source: "/:path*", headers: baseSecurity },
      { source: "/:path*", has: [{ type: "query", key: "rp_preview" }], headers: editorPreviewFraming },
      {
        source: "/admin/:path*",
        headers: [...privateTokenHeaders, { key: "Cache-Control", value: "no-store, max-age=0" }],
      },
      {
        source: "/api/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" }],
      },
      { source: "/booking/:path*", headers: privateTokenHeaders },
      { source: "/manage/:path*", headers: privateTokenHeaders },
      { source: "/waiver/:path*", headers: privateTokenHeaders },
      { source: "/review/:path*", headers: privateTokenHeaders },
      { source: "/checkout/:path*", headers: privateTokenHeaders },
      { source: "/gift-cards/success", headers: privateTokenHeaders },
      { source: "/api/admin/emails/:id", headers: adminIframeOverride },
      { source: "/api/admin/campaigns/:id/preview", headers: adminIframeOverride },
      {
        source: "/api/dev/emails/:template",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "base-uri 'self'; object-src 'none'; frame-ancestors 'self'" },
        ],
      },
    ];
  },
};

export default nextConfig;
