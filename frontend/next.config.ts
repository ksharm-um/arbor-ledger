import type { NextConfig } from "next";

// The portals are client-rendered dashboards that talk to the FastAPI control plane directly
// (NEXT_PUBLIC_API_URL), so Cache Components / Partial Prefetching are intentionally left off.
const nextConfig: NextConfig = {
  devIndicators: false,
  env: process.env.VERCEL ? { NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL ?? "" } : {},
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
