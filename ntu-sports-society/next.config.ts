import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

export default function nextConfig(phase: string): NextConfig {
  return {
    reactStrictMode: true,
    images: {
      formats: ["image/avif", "image/webp"],
      minimumCacheTTL: 86400,
      remotePatterns: [
        {
          protocol: "https",
          hostname: "**.supabase.co",
        },
      ],
    },
    // Keep .next-dev for local dev to avoid polluting the workspace.
    // Production builds (including Vercel) MUST use the default ".next" dir.
    ...(phase === PHASE_DEVELOPMENT_SERVER ? { distDir: ".next-dev" } : {}),
  };
}
