import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  allowedDevOrigins: ["192.168.122.125"],
  output: "standalone",
  // instrumentation.js is loaded automatically in Next.js 16+
  // No experimental flag needed — instrumentationHook was removed in v15
};

export default nextConfig;
