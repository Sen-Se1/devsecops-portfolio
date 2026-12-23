"use strict";

// `jose` v6 is ESM-only: load it dynamically so CommonJS callers and Jest both work.
let jose;
async function getJose() {
  if (!jose) jose = await import("jose");
  return jose;
}

// Internal cluster URL used to fetch the JWKS — reachable pod-to-pod.
const KEYCLOAK_INTERNAL =
  process.env.KEYCLOAK_ISSUER ||
  "http://keycloak-keycloakx-http.keycloak.svc.cluster.local:8080/auth/realms/portfolio";

// Public URL embedded by Keycloak in the `iss` claim of issued tokens.
// Allow the HTTPS public issuer (KC_HOSTNAME) and the legacy HTTP public issuer
// (KC_HOSTNAME_STRICT=false), plus the internal cluster URL for service tokens.
const KEYCLOAK_PUBLIC_ISSUERS = [
  process.env.KEYCLOAK_PUBLIC_ISSUER,
  "https://keycloak.portfolio.local/auth/realms/portfolio",
  "http://keycloak.portfolio.local/auth/realms/portfolio",
  KEYCLOAK_INTERNAL,
].filter(Boolean);

const JWKS_URI = `${KEYCLOAK_INTERNAL}/protocol/openid-connect/certs`;

// Cache the JWKS remote key set (re-fetched automatically on key rotation)
let keysPromise;
function getJWKS() {
  if (!keysPromise) {
    keysPromise = getJose().then(({ createRemoteJWKSet }) =>
      createRemoteJWKSet(new URL(JWKS_URI)),
    );
  }
  return keysPromise;
}

/**
 * Express middleware: validates a Bearer JWT issued by Keycloak.
 * Attaches the decoded payload to req.auth.
 */
async function jwtAuth(req, res, next) {
  const authHeader = req.headers["authorization"] || "";
  if (!authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Missing or malformed Authorization header" });
  }
  const token = authHeader.slice(7);
  try {
    const keys = await getJWKS();
    const { jwtVerify } = await getJose();
    let payload;
    let lastError;
    for (const issuer of KEYCLOAK_PUBLIC_ISSUERS) {
      try {
        ({ payload } = await jwtVerify(token, keys, { issuer }));
        break;
      } catch (err) {
        lastError = err;
      }
    }
    if (!payload) throw lastError;
    req.auth = payload;
    return next();
  } catch (err) {
    return res.status(401).json({ error: "Invalid or expired token", detail: err.message });
  }
}

/**
 * Middleware factory: requires the caller to hold at least one of the given realm roles.
 */
function requireRole(...roles) {
  return (req, res, next) => {
    const userRoles = req.auth?.realm_access?.roles ?? [];
    const hasRole = roles.some((r) => userRoles.includes(r));
    if (!hasRole) {
      return res.status(403).json({ error: "Insufficient role", required: roles });
    }
    return next();
  };
}

module.exports = { jwtAuth, requireRole };
