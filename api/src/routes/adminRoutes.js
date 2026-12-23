"use strict";

const express = require("express");
const { jwtAuth, requireRole } = require("../middleware/jwtAuth");

const router = express.Router();

/**
 * GET /api/admin/status
 * Protected: requires a valid Keycloak JWT with the app-user or app-admin role.
 */
router.get(
  "/admin/status",
  jwtAuth,
  requireRole("app-user", "app-admin"),
  (req, res) => {
    res.json({
      authenticated: true,
      subject: req.auth.sub,
      username: req.auth.preferred_username,
      roles: req.auth.realm_access?.roles ?? [],
    });
  },
);

module.exports = router;
