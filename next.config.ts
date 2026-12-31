import type { NextConfig } from "next";

// Static export: the same `out/` runs in browsers and inside Capacitor.
// Cache Components / Partial Prefetching are unsupported with `output: 'export'`.
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
