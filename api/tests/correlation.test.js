/* eslint-disable @typescript-eslint/no-require-imports */
const request = require("supertest");

const app = require("../src/app");
const {
  CORRELATION_ID_HEADER,
  normalizeCorrelationId,
} = require("../src/middleware/correlation");

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

describe("correlation ID middleware", () => {
  let logSpy;

  beforeEach(() => {
    logSpy = jest.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    logSpy.mockRestore();
  });

  function requestLogs() {
    return logSpy.mock.calls
      .map(([line]) => {
        try {
          return JSON.parse(line);
        } catch {
          return null;
        }
      })
      .filter((entry) => entry && entry.msg === "request completed");
  }

  it("keeps a valid frontend correlation ID, echoes it and logs it", async () => {
    const correlationId = "frontend-abc_123";

    const response = await request(app)
      .get("/api/health")
      .set(CORRELATION_ID_HEADER, correlationId);

    expect(response.status).toBe(200);
    expect(response.headers[CORRELATION_ID_HEADER]).toBe(correlationId);

    const [entry] = requestLogs();
    expect(entry).toMatchObject({
      correlationId,
      method: "GET",
      route: "/api/health",
      status: 200,
    });
    expect(entry.durationMs).toBeGreaterThanOrEqual(0);
  });

  it("generates a UUID and logs it when the frontend sends no header", async () => {
    const response = await request(app).get("/api/health");

    const correlationId = response.headers[CORRELATION_ID_HEADER];
    expect(correlationId).toMatch(UUID_PATTERN);
    expect(requestLogs()[0].correlationId).toBe(correlationId);
  });

  it("replaces an unsafe incoming header instead of trusting it", async () => {
    const response = await request(app)
      .get("/api/health")
      .set(CORRELATION_ID_HEADER, "unsafe value with spaces");

    const correlationId = response.headers[CORRELATION_ID_HEADER];
    expect(correlationId).toMatch(UUID_PATTERN);
    expect(correlationId).not.toBe("unsafe value with spaces");
    expect(normalizeCorrelationId("unsafe value with spaces")).toBeNull();
  });

  it("logs unmatched routes with their correlation ID", async () => {
    const correlationId = "frontend-404";

    const response = await request(app)
      .get("/api/does-not-exist")
      .set(CORRELATION_ID_HEADER, correlationId);

    expect(response.status).toBe(404);
    expect(requestLogs()[0]).toMatchObject({
      correlationId,
      route: "unmatched",
      status: 404,
    });
  });
});
