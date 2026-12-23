import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": import.meta.dirname,
      // Next.js resolves this one itself; outside it, use the package's empty server version.
      "server-only": path.join(import.meta.dirname, "node_modules/next/dist/compiled/server-only/empty.js"),
    },
  },
  test: { include: ["tests/**/*.test.ts"], env: { NEXT_PUBLIC_SITE_URL: "https://auradepth.example" } },
});
