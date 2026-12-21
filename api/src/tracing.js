/**
 * tracing.js — OpenTelemetry instrumentation for the Express API
 *
 * Must be required BEFORE any other module so that auto-instrumentation
 * can patch Express, Prisma, http, and DNS before they are first loaded.
 *
 * Usage: node --require ./src/tracing.js src/server.js
 *   (see Dockerfile CMD)
 *
 * Environment variables (all optional — safe defaults for local dev):
 *   OTEL_SERVICE_NAME        default: "devsecops-portfolio-api"
 *   OTEL_EXPORTER_OTLP_ENDPOINT  default: "http://localhost:4318"
 *   OTEL_TRACES_SAMPLER      default: "always_on"
 */
"use strict";

const { NodeSDK } = require("@opentelemetry/sdk-node");
const { OTLPTraceExporter } = require("@opentelemetry/exporter-trace-otlp-http");
const { getNodeAutoInstrumentations } = require("@opentelemetry/auto-instrumentations-node");
const { resourceFromAttributes } = require("@opentelemetry/resources");
const { ATTR_SERVICE_NAME, ATTR_SERVICE_VERSION } = require("@opentelemetry/semantic-conventions");

const SERVICE_NAME = process.env.OTEL_SERVICE_NAME || "devsecops-portfolio-api";
const OTLP_ENDPOINT = process.env.OTEL_EXPORTER_OTLP_ENDPOINT || "http://localhost:4318";

const sdk = new NodeSDK({
  resource: resourceFromAttributes({
    [ATTR_SERVICE_NAME]: SERVICE_NAME,
    [ATTR_SERVICE_VERSION]: process.env.npm_package_version || "1.0.0",
    "deployment.environment": process.env.NODE_ENV || "production",
  }),

  traceExporter: new OTLPTraceExporter({
    // /v1/traces appended automatically by the OTLP exporter
    url: `${OTLP_ENDPOINT}/v1/traces`,
  }),

  instrumentations: [
    getNodeAutoInstrumentations({
      // Auto-instruments: http, express, dns, pg, prisma-client, etc.
      "@opentelemetry/instrumentation-fs": { enabled: false }, // too noisy
      "@opentelemetry/instrumentation-express": { enabled: true },
      "@opentelemetry/instrumentation-http": { enabled: true },
    }),
  ],
});

sdk.start();
console.log(`[tracing] OpenTelemetry started — service=${SERVICE_NAME} exporter=${OTLP_ENDPOINT}`);

// Flush spans on graceful shutdown
process.on("SIGTERM", () => sdk.shutdown().finally(() => process.exit(0)));
process.on("SIGINT",  () => sdk.shutdown().finally(() => process.exit(0)));
