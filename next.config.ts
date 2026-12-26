import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  // /api/shader hashes the file as served; files in public/ aren't part of the server functions by themselves.
  outputFileTracingIncludes: {
    "/api/shader": ["./public/shaders/parallax.frag"],
    "/api/sync-state": ["./public/shaders/parallax.frag"],
  },
  async headers() {
    return [
      {
        source: "/shaders/:file*.frag",
        headers: [{ key: "Content-Type", value: "text/plain; charset=utf-8" }],
      },
    ];
  },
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
