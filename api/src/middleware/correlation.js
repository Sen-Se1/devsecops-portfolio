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

    console.log(
      JSON.stringify({
        level: "info",
        msg: "request completed",
        correlationId,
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
