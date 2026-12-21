const request = require("supertest");
const app = require("../src/app");

describe("GET /api/metrics", () => {
  it("exposes request count, errors and latency in Prometheus format", async () => {
    await request(app).get("/api/health").expect(200);
    await request(app).get("/api/does-not-exist").expect(404);

    const response = await request(app).get("/api/metrics").expect(200);

    expect(response.headers["content-type"]).toMatch(/text\/plain/);
    expect(response.text).toContain("# TYPE http_requests_total counter");
    expect(response.text).toContain(
      'http_requests_total{method="GET",route="/api/health",status="200"} 1',
    );
    expect(response.text).toContain(
      'http_requests_total{method="GET",route="unmatched",status="404"} 1',
    );

    expect(response.text).toContain(
      "# TYPE http_request_errors_total counter",
    );
    expect(response.text).toContain(
      'http_request_errors_total{method="GET",route="unmatched",status="404"} 1',
    );
    expect(response.text).not.toContain(
      'http_request_errors_total{method="GET",route="/api/health"',
    );

    expect(response.text).toContain(
      "# TYPE http_request_duration_seconds histogram",
    );
    expect(response.text).toContain(
      'http_request_duration_seconds_bucket{le="+Inf",method="GET",route="/api/health"} 1',
    );
    expect(response.text).toMatch(
      /http_request_duration_seconds_sum\{method="GET",route="\/api\/health"\} \d+\.\d+/,
    );
    expect(response.text).toContain(
      'http_request_duration_seconds_count{method="GET",route="/api/health"} 1',
    );

    // The scrape endpoint itself is deliberately not counted.
    expect(response.text).not.toContain('route="/api/metrics"');
  });
});
