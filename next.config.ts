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
  // Enable OpenTelemetry instrumentation hook (loads instrumentation.js on server start)
  experimental: {
    instrumentationHook: true,
  },
};

export default nextConfig;
