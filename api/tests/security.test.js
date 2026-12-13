const request = require("supertest");
const app = require("../src/app");

describe("API security tests", () => {
  // 1. Verify the behavior for a non-existent route
  test("GET /api/unknown should return 404", async () => {
    const response = await request(app).get("/api/unknown");

    expect(response.status).toBe(404);
  });

  // 2. Verify the rejection of malformed JSON
  test("POST with malformed JSON should return 400", async () => {
    const response = await request(app)
      .post("/api/health")
      .set("Content-Type", "application/json")
      .send('{"name":');

    expect(response.status).toBe(400);
  });

  // 3. Verify that an injection attempt does not crash the API
  test("SQL injection-like input should not crash the API", async () => {
    const payload = "' OR '1'='1";

    const response = await request(app)
      .get("/api/health")
      .query({ input: payload });

    expect(response.status).toBe(200);
    expect(response.body.status).toBe("ok");
    expect(response.text).not.toMatch(/SQL syntax|database error/i);
  });

  // 4. Verify the behavior for a very long input
  test("Very long query parameter should not crash the API", async () => {
    const payload = "A".repeat(5000);

    const response = await request(app)
      .get("/api/health")
      .query({ input: payload });

    expect(response.status).toBe(200);
    expect(response.body.status).toBe("ok");
  });

  // 5. Verify the JSON body size limit
  test("Oversized JSON body should return 413", async () => {
    const payload = { data: "A".repeat(15000) };

    const response = await request(app)
      .post("/api/health")
      .send(payload);

    expect(response.status).toBe(413);
  });
});