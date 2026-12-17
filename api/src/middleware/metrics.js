/**
 * Minimal Prometheus exposition for application-level HTTP metrics.
 *
 * No extra dependency: the API already runs a small Express 5 image and the
 * three metrics below are all we need (requests, errors, latency). Counters are
 * kept in memory per process, like the rest of this demo deployment.
 */

const DURATION_BUCKETS = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10];

const httpRequestsTotal = new Map();
const httpRequestErrorsTotal = new Map();
const httpRequestDuration = new Map();

function escapeLabelValue(value) {
  return String(value)
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\n/g, "\\n");
}

function formatLabels(labels) {
  return Object.entries(labels)
    .map(([name, value]) => `${name}="${escapeLabelValue(value)}"`)
    .join(",");
}

function counterKey(method, route, status) {
  return `${method}|${route}|${status}`;
}

function durationKey(method, route) {
  return `${method}|${route}`;
}

function increment(counter, key) {
  counter.set(key, (counter.get(key) || 0) + 1);
}

/** Use the Express route pattern, never the raw URL, to keep cardinality low. */
function routeLabel(req) {
  if (!req.route || !req.route.path) return "unmatched";
  const path = Array.isArray(req.route.path)
    ? req.route.path.join("|")
    : req.route.path;
  return `/api${path.startsWith("/") ? "" : "/"}${path}`;
}

function recordDuration(method, route, seconds) {
  const key = durationKey(method, route);
  const histogram =
    httpRequestDuration.get(key) ||
    { buckets: DURATION_BUCKETS.map(() => 0), sum: 0, count: 0 };

  DURATION_BUCKETS.forEach((bound, index) => {
    if (seconds <= bound) histogram.buckets[index] += 1;
  });
  histogram.sum += seconds;
  histogram.count += 1;
  httpRequestDuration.set(key, histogram);
}

function metricsMiddleware(req, res, next) {
  // Do not measure the scrape itself, otherwise every poll adds samples.
  if (req.path === "/api/metrics" || req.path === "/metrics") return next();

  const start = process.hrtime.bigint();

  res.on("finish", () => {
    const seconds = Number(process.hrtime.bigint() - start) / 1e9;
    const method = req.method;
    const route = routeLabel(req);
    const status = String(res.statusCode);

    increment(httpRequestsTotal, counterKey(method, route, status));
    if (res.statusCode >= 400) {
      increment(httpRequestErrorsTotal, counterKey(method, route, status));
    }
    recordDuration(method, route, seconds);
  });

  next();
}

function parseCounterKey(key, withStatus) {
  const [method, route, status] = key.split("|");
  return withStatus ? { method, route, status } : { method, route };
}

function renderCounter(name, help, counter, withStatus = true) {
  const lines = [`# HELP ${name} ${help}`, `# TYPE ${name} counter`];

  for (const key of [...counter.keys()].sort()) {
    lines.push(
      `${name}{${formatLabels(parseCounterKey(key, withStatus))}} ${counter.get(key)}`,
    );
  }
  return lines;
}

function renderDuration() {
  const lines = [
    "# HELP http_request_duration_seconds HTTP request latency in seconds.",
    "# TYPE http_request_duration_seconds histogram",
  ];

  for (const key of [...httpRequestDuration.keys()].sort()) {
    const { method, route } = parseCounterKey(key, false);
    const histogram = httpRequestDuration.get(key);

    DURATION_BUCKETS.forEach((bound, index) => {
      lines.push(
        `http_request_duration_seconds_bucket{${formatLabels({ le: String(bound), method, route })}} ${histogram.buckets[index]}`,
      );
    });
    lines.push(
      `http_request_duration_seconds_bucket{${formatLabels({ le: "+Inf", method, route })}} ${histogram.count}`,
    );
    lines.push(
      `http_request_duration_seconds_sum{${formatLabels({ method, route })}} ${histogram.sum.toFixed(6)}`,
    );
    lines.push(
      `http_request_duration_seconds_count{${formatLabels({ method, route })}} ${histogram.count}`,
    );
  }
  return lines;
}

function renderMetrics() {
  return [
    ...renderCounter(
      "http_requests_total",
      "Total number of HTTP requests handled by the API.",
      httpRequestsTotal,
    ),
    ...renderCounter(
      "http_request_errors_total",
      "Total number of HTTP requests with a 4xx or 5xx status.",
      httpRequestErrorsTotal,
    ),
    ...renderDuration(),
    "",
  ].join("\n");
}

function metricsHandler(_req, res) {
  res.set("Content-Type", "text/plain; version=0.0.4; charset=utf-8");
  res.set("Cache-Control", "no-store");
  res.status(200).send(renderMetrics());
}

module.exports = { metricsMiddleware, metricsHandler, renderMetrics };
