const express = require("express");
const { metricsHandler } = require("../middleware/metrics");

const router = express.Router();

router.get("/metrics", metricsHandler);

module.exports = router;
