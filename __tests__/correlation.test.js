/* eslint-disable @typescript-eslint/no-require-imports */
// lib/api.ts uses next/cache's io() to keep crypto.randomUUID() out of the
// prerender. It resolves immediately outside Next, so mock it in this unit test
// rather than loading Next's server-only modules into jsdom.
jest.mock("next/cache", () => ({
  io: jest.fn().mockResolvedValue(undefined),
}));

const CORRELATION_HEADER = "X-Correlation-ID";
const SAFE_ID_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;

describe("frontend correlation ID propagation", () => {
  beforeEach(() => {
    jest.resetModules();
    process.env.API_URL = "http://api.test";
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ success: true }),
    });
  });

  afterEach(() => {
    delete process.env.API_URL;
    jest.restoreAllMocks();
  });

  it("adds a fresh correlation ID to every GET request", async () => {
    const { getProjects } = require("../lib/api");

    await getProjects();
    await getProjects();

    const ids = global.fetch.mock.calls.map(
      ([, init]) => init.headers[CORRELATION_HEADER],
    );
    expect(ids).toHaveLength(2);
    expect(ids[0]).toMatch(SAFE_ID_PATTERN);
    expect(ids[1]).toMatch(SAFE_ID_PATTERN);
    expect(ids[0]).not.toBe(ids[1]);
  });

  it("adds the correlation ID alongside Content-Type on POST", async () => {
    const { submitContact } = require("../lib/api");

    await submitContact({
      name: "Test",
      email: "test@example.com",
      message: "hello",
    });

    const [, init] = global.fetch.mock.calls[0];
    expect(init.method).toBe("POST");
    expect(init.headers["Content-Type"]).toBe("application/json");
    expect(init.headers[CORRELATION_HEADER]).toMatch(SAFE_ID_PATTERN);
  });

  it("includes the correlation ID in API failure errors for debugging", async () => {
    global.fetch.mockResolvedValue({
      ok: false,
      status: 500,
      json: async () => [],
    });
    const { getProjects } = require("../lib/api");

    await expect(getProjects()).rejects.toThrow(/correlationId=/);

    const [, init] = global.fetch.mock.calls[0];
    expect(init.headers[CORRELATION_HEADER]).toMatch(SAFE_ID_PATTERN);
  });
});
