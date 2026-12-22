const fs = require("fs");
const os = require("os");
const path = require("path");
const request = require("supertest");
const app = require("../src/app");

function writeFlags(filePath, flags, mtimeOffsetSec = 0) {
  fs.writeFileSync(filePath, JSON.stringify(flags, null, 2), "utf8");
  if (mtimeOffsetSec !== 0) {
    const future = new Date(Date.now() + mtimeOffsetSec * 1000);
    fs.utimesSync(filePath, future, future);
  }
}

describe("OpenFeature feature flags", () => {
  let tempDir;
  let flagsFile;
  const originalFlagsFile = process.env.FEATURE_FLAGS_FILE;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "openfeature-test-"));
    flagsFile = path.join(tempDir, "flags.json");
    process.env.FEATURE_FLAGS_FILE = flagsFile;
  });

  afterEach(() => {
    if (originalFlagsFile === undefined) {
      delete process.env.FEATURE_FLAGS_FILE;
    } else {
      process.env.FEATURE_FLAGS_FILE = originalFlagsFile;
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("returns default disabled values when flags are off", async () => {
    writeFlags(flagsFile, {
      "featured-projects-banner": {
        variants: { on: true, off: false },
        defaultVariant: "off",
        disabled: false,
      },
      "show-projects-count": {
        variants: { on: true, off: false },
        defaultVariant: "off",
        disabled: false,
      },
    });

    const featuresRes = await request(app).get("/api/features");
    expect(featuresRes.status).toBe(200);
    expect(featuresRes.body).toEqual({
      features: {
        "featured-projects-banner": false,
        "show-projects-count": false,
      },
    });

    const announcementRes = await request(app).get("/api/features/announcement");
    expect(announcementRes.status).toBe(404);
    expect(announcementRes.body.enabled).toBe(false);
  });

  it("activates features dynamically without redeploying or restarting", async () => {
    writeFlags(flagsFile, {
      "featured-projects-banner": {
        variants: { on: true, off: false },
        defaultVariant: "off",
        disabled: false,
      },
      "show-projects-count": {
        variants: { on: true, off: false },
        defaultVariant: "off",
        disabled: false,
      },
    });

    const beforeRes = await request(app).get("/api/features/announcement");
    expect(beforeRes.status).toBe(404);

    // Update the JSON file in place (simulating a ConfigMap update)
    writeFlags(
      flagsFile,
      {
        "featured-projects-banner": {
          variants: { on: true, off: false },
          defaultVariant: "on",
          disabled: false,
        },
        "show-projects-count": {
          variants: { on: true, off: false },
          defaultVariant: "off",
          disabled: false,
        },
      },
      5,
    );

    const afterBannerRes = await request(app).get("/api/features/announcement");
    expect(afterBannerRes.status).toBe(200);
    expect(afterBannerRes.body.enabled).toBe(true);
    expect(afterBannerRes.body.banner).toBeTruthy();
    expect(afterBannerRes.body.projectsCount).toBeUndefined();

    // Toggle the second flag without restarting
    writeFlags(
      flagsFile,
      {
        "featured-projects-banner": {
          variants: { on: true, off: false },
          defaultVariant: "on",
          disabled: false,
        },
        "show-projects-count": {
          variants: { on: true, off: false },
          defaultVariant: "on",
          disabled: false,
        },
      },
      10,
    );

    const afterCountRes = await request(app).get("/api/features/announcement");
    expect(afterCountRes.status).toBe(200);
    expect(afterCountRes.body.enabled).toBe(true);
    expect(afterCountRes.body.projectsCount).toBeGreaterThan(0);
  });

  it("fails safe to default values when the flags file does not exist", async () => {
    process.env.FEATURE_FLAGS_FILE = path.join(tempDir, "missing.json");

    const featuresRes = await request(app).get("/api/features");
    expect(featuresRes.status).toBe(200);
    expect(featuresRes.body).toEqual({
      features: {
        "featured-projects-banner": false,
        "show-projects-count": false,
      },
    });
  });
});

