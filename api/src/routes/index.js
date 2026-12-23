const express = require("express");

const router = express.Router();

router.use(require("./metricsRoutes"));
router.use(require("./healthRoutes"));
router.use(require("./featureFlagRoutes"));
router.use(require("./profileRoutes"));
router.use(require("./projectRoutes"));
router.use(require("./skillRoutes"));
router.use(require("./contactRoutes"));
router.use(require("./adminRoutes"));

module.exports = router;