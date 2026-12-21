/* eslint-disable @typescript-eslint/no-require-imports */
"use strict";

const { randomUUID } = require("crypto");

const CORRELATION_ID_HEADER = "x-correlation-id";
const SAFE_CORRELATION_ID = /^[A-Za-z0-9._:-]{1,128}$/;

/**
 * Accept only simple, bounded header values. This prevents header/log injection
 * and keeps the value safe to echo back in the response.
 */
function normalizeCorrelationId(value) {
  if (typeof value !== "string") return null;

  const trimmed = value.trim();
  return SAFE_CORRELATION_ID.test(trimmed) ? trimmed : null;
}

/**
 * Adds a correlation ID to every request and echoes it in the response.
 * Downstream logs can use `req.correlationId` to join frontend and API events.
 */
function correlationIdMiddleware(req, res, next) {
  const correlationId =
    normalizeCorrelationId(req.get(CORRELATION_ID_HEADER)) || randomUUID();

  req.correlationId = correlationId;
  res.locals.correlationId = correlationId;
  res.setHeader(CORRELATION_ID_HEADER, correlationId);

  const startedAt = process.hrtime.bigint();

  res.on("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    const route = req.route?.path
      ? `${req.baseUrl}${String(req.route.path)}`
      : "unmatched";

    // Attach the active OTel trace/span when available so Grafana can pivot
    // log -> trace (Loki derived field / Tempo correlation).
    let traceId;
    let spanId;
    try {
      const { trace, isSpanContextValid } = require("@opentelemetry/api");
      const span = trace.getActiveSpan();
      const ctx = span && span.spanContext();
      if (ctx && isSpanContextValid(ctx)) {
        traceId = ctx.traceId;
        spanId = ctx.spanId;
      }
    } catch (_) {
      // tracing disabled/unavailable: keep logging without trace fields
    }

    console.log(
      JSON.stringify({
        level: "info",
        msg: "request completed",
        correlationId,
        traceId,
        spanId,
        method: req.method,
        route,
        status: res.statusCode,
        durationMs: Number(durationMs.toFixed(2)),
      }),
    );
  });

  next();
}

module.exports = {
  CORRELATION_ID_HEADER,
  correlationIdMiddleware,
  normalizeCorrelationId,
};
