const express = require("express");
const cors = require("cors");
const helmet = require("helmet");

const apiRoutes = require("./routes");
const ApiError = require("./utils/ApiError");
const errorHandler = require("./middleware/errorHandler");
const { metricsMiddleware } = require("./middleware/metrics");
const {
  CORRELATION_ID_HEADER,
  correlationIdMiddleware,
} = require("./middleware/correlation");

// Stateless JSON API: no cookies or sessions, CORS credentials disabled, so CSRF does not apply.
// nosemgrep: javascript.express.security.audit.express-check-csurf-middleware-usage.express-check-csurf-middleware-usage
const app = express();

const allowedOrigins = (process.env.CORS_ORIGIN || "http://localhost:3000")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins,
    credentials: false,
    allowedHeaders: ["Content-Type", "Authorization", CORRELATION_ID_HEADER],
  }),
);

app.use(helmet());
app.use(express.json({ limit: "10kb" }));

// Propagate the frontend correlation ID (or generate one) before any handler.
app.use(correlationIdMiddleware);

// Observe every served request (including 404/500) before routing it.
app.use(metricsMiddleware);

app.use("/api", apiRoutes);

app.use((req, res, next) => {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
});

app.use(errorHandler);

module.exports = app;
