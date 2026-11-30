import type { NextConfig } from "next";

const uploadMb = Number(process.env.MAX_UPLOAD_MB || 20);
const bodyLimitMb = Math.min(Math.max((Number.isFinite(uploadMb) ? uploadMb : 20) + 2, 8), 40);

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  experimental: {
    serverActions: {
      bodySizeLimit: `${bodyLimitMb}mb`,
    },
    proxyClientMaxBodySize: `${bodyLimitMb}mb`,
  },
  async headers() {
    const shared = [
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
    ];
    return [
      { source: "/:path*", headers: shared },
      { source: "/dashboard/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
      { source: "/applications/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
      { source: "/admin/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
      { source: "/files/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
      {
        source: "/files/:versionId",
        has: [{ type: "query", key: "disposition", value: "inline" }],
        headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }],
      },
    ];
  },
};

export default nextConfig;
