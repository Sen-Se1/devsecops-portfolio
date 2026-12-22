const fs = require("fs");
const path = require("path");
const {
  OpenFeature,
  InMemoryProvider,
  StandardResolutionReasons,
} = require("@openfeature/server-sdk");

const DEFAULT_FLAGS_FILE = path.join(__dirname, "feature-flags.json");
const PROVIDER_DOMAIN = "devsecops-portfolio-api";

function getFlagsFilePath() {
  return process.env.FEATURE_FLAGS_FILE || DEFAULT_FLAGS_FILE;
}

/**
 * OpenFeature provider backed by a JSON file (e.g. mounted from a Kubernetes
 * ConfigMap). Reloads automatically when the file changes so feature flags
 * can be toggled without rebuilding or redeploying the application.
 */
class FileFeatureFlagProvider {
  constructor(filePath = getFlagsFilePath()) {
    this.metadata = { name: "file-feature-flag-provider" };
    this.filePath = filePath;
    this.lastMtimeMs = null;
    this.flags = {};
    this.delegate = new InMemoryProvider({});
    this.reloadIfChanged();
  }

  reloadIfChanged() {
    try {
      const stats = fs.statSync(this.filePath);
      if (this.lastMtimeMs === stats.mtimeMs) {
        return;
      }

      const raw = fs.readFileSync(this.filePath, "utf8");
      const parsed = JSON.parse(raw);

      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        this.flags = parsed;
        this.delegate = new InMemoryProvider(parsed);
        this.lastMtimeMs = stats.mtimeMs;
      }
    } catch (error) {
      if (this.lastMtimeMs === null) {
        // Fail safe: keep empty flags and fall back to each call's defaultValue.
        this.flags = {};
        this.delegate = new InMemoryProvider({});
      }
      if (process.env.NODE_ENV !== "test") {
        console.warn(
          `[openfeature] Unable to read flags from ${this.filePath}: ${error.message}`,
        );
      }
    }
  }

  resolveBooleanEvaluation(flagKey, defaultValue, context, logger) {
    this.reloadIfChanged();
    if (!(flagKey in this.flags)) {
      return {
        value: defaultValue,
        reason: StandardResolutionReasons.DEFAULT,
      };
    }
    return this.delegate.resolveBooleanEvaluation(
      flagKey,
      defaultValue,
      context,
      logger,
    );
  }

  resolveStringEvaluation(flagKey, defaultValue, context, logger) {
    this.reloadIfChanged();
    if (!(flagKey in this.flags)) {
      return {
        value: defaultValue,
        reason: StandardResolutionReasons.DEFAULT,
      };
    }
    return this.delegate.resolveStringEvaluation(
      flagKey,
      defaultValue,
      context,
      logger,
    );
  }

  resolveNumberEvaluation(flagKey, defaultValue, context, logger) {
    this.reloadIfChanged();
    if (!(flagKey in this.flags)) {
      return {
        value: defaultValue,
        reason: StandardResolutionReasons.DEFAULT,
      };
    }
    return this.delegate.resolveNumberEvaluation(
      flagKey,
      defaultValue,
      context,
      logger,
    );
  }

  resolveObjectEvaluation(flagKey, defaultValue, context, logger) {
    this.reloadIfChanged();
    if (!(flagKey in this.flags)) {
      return {
        value: defaultValue,
        reason: StandardResolutionReasons.DEFAULT,
      };
    }
    return this.delegate.resolveObjectEvaluation(
      flagKey,
      defaultValue,
      context,
      logger,
    );
  }
}

let activeFilePath = null;

function getFeatureClient() {
  const currentFilePath = getFlagsFilePath();
  if (activeFilePath !== currentFilePath) {
    const provider = new FileFeatureFlagProvider(currentFilePath);
    OpenFeature.setProvider(PROVIDER_DOMAIN, provider);
    activeFilePath = currentFilePath;
  }
  return OpenFeature.getClient(PROVIDER_DOMAIN);
}

async function evaluateFeatureFlags() {
  const client = getFeatureClient();
  const [featuredProjectsBanner, showProjectsCount] = await Promise.all([
    client.getBooleanValue("featured-projects-banner", false),
    client.getBooleanValue("show-projects-count", false),
  ]);

  return {
    "featured-projects-banner": featuredProjectsBanner,
    "show-projects-count": showProjectsCount,
  };
}

module.exports = {
  FileFeatureFlagProvider,
  getFlagsFilePath,
  getFeatureClient,
  evaluateFeatureFlags,
};

