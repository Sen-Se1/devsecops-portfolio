const express = require("express");
const {
  evaluateFeatureFlags,
  getFeatureClient,
} = require("../config/featureFlags");
const { projects } = require("../data");

const router = express.Router();

router.get("/features", async (_req, res, next) => {
  try {
    const features = await evaluateFeatureFlags();
    res.status(200).json({ features });
  } catch (error) {
    next(error);
  }
});

router.get("/features/announcement", async (_req, res, next) => {
  try {
    const client = getFeatureClient();
    const bannerEnabled = await client.getBooleanValue(
      "featured-projects-banner",
      false,
    );

    if (!bannerEnabled) {
      res.status(404).json({
        enabled: false,
        message: "Feature 'featured-projects-banner' is currently disabled.",
      });
      return;
    }

    const showCount = await client.getBooleanValue("show-projects-count", false);
    const payload = {
      enabled: true,
      banner: "New DevSecOps projects are now highlighted in the portfolio!",
    };

    if (showCount) {
      payload.projectsCount = projects.length;
    }

    res.status(200).json(payload);
  } catch (error) {
    next(error);
  }
});

module.exports = router;

