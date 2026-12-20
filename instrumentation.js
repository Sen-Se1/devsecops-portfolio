/**
 * instrumentation.js — OpenTelemetry instrumentation for Next.js
 *
 * Next.js calls register() once when the server starts (Node.js runtime only).
 * @vercel/otel wraps the official OTel SDK with sensible defaults and handles
 * the edge/node split automatically.
 *
 * Environment variables (all optional):
 *   OTEL_SERVICE_NAME            default: "devsecops-portfolio-frontend"
 *   OTEL_EXPORTER_OTLP_ENDPOINT  default: "http://localhost:4318"
 *   NEXT_OTEL_VERBOSE            set to "1" to log every span
 */

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { registerOTel } = await import("@vercel/otel");

    registerOTel({
      serviceName:
        process.env.OTEL_SERVICE_NAME || "devsecops-portfolio-frontend",

      // OTLP HTTP exporter — points at the OTel Collector
      // The collector forwards traces to Jaeger
      traceExporter: "otlp",
    });
  }
}
