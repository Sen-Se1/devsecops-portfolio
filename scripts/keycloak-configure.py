#!/usr/bin/env python3
"""
Creates the portfolio realm, portfolio-app OIDC client, realm roles, and
a test user in Keycloak, then verifies ROPC, Client Credentials and
token introspection flows.

Requires keycloak.portfolio.local to resolve (add to /etc/hosts):
  192.168.122.115  keycloak.portfolio.local

Usage:
  python3 scripts/keycloak-configure.py
"""

import base64
import json
import sys
import urllib.error
import urllib.parse
import urllib.request

BASE = "https://keycloak.portfolio.local/auth"
ADMIN_USER = "admin"
ADMIN_PASS = "K3ycl04k@Admin!"
CLIENT_ID_NAME = "portfolio-app"
CLIENT_SECRET_VALUE = "R4bYZnTQTf8zVEOhsGgrw6bCnGBSN8KW"

# Disable SSL verification for the self-signed portfolio CA
import ssl
CTX = ssl.create_default_context()
CTX.check_hostname = False
CTX.verify_mode = ssl.CERT_NONE


def get_token(realm="master"):
    data = urllib.parse.urlencode({
        "client_id": "admin-cli",
        "username": ADMIN_USER,
        "password": ADMIN_PASS,
        "grant_type": "password",
    }).encode()
    req = urllib.request.Request(
        f"{BASE}/realms/{realm}/protocol/openid-connect/token",
        data=data, method="POST",
    )
    req.add_header("Content-Type", "application/x-www-form-urlencoded")
    with urllib.request.urlopen(req, context=CTX) as r:
        return json.load(r)["access_token"]


def api(method, path, body=None, token=None):
    url = f"{BASE}/admin{path}"
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("Authorization", f"Bearer {token}")
    if body is not None:
        req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, context=CTX) as r:
            loc = r.headers.get("Location", "")
            try:
                rb = json.load(r)
            except Exception:
                rb = {}
            return r.status, rb, loc
    except urllib.error.HTTPError as e:
        body_bytes = e.read()
        try:
            rb = json.loads(body_bytes)
        except Exception:
            rb = {"raw": body_bytes.decode(errors="replace")}
        return e.code, rb, ""


def decode_jwt_payload(jwt):
    part = jwt.split(".")[1]
    padded = part + "=" * (4 - len(part) % 4)
    return json.loads(base64.b64decode(padded))


def oidc_post(path, data):
    encoded = urllib.parse.urlencode(data).encode()
    req = urllib.request.Request(
        f"{BASE}/realms/portfolio/protocol/openid-connect/{path}",
        data=encoded, method="POST",
    )
    req.add_header("Content-Type", "application/x-www-form-urlencoded")
    with urllib.request.urlopen(req, context=CTX) as r:
        return json.load(r)


# ---------------------------------------------------------------------------
# 1. Realm
# ---------------------------------------------------------------------------
token = get_token()
status, _, _ = api("POST", "/realms", {
    "realm": "portfolio",
    "displayName": "DevSecOps Portfolio",
    "enabled": True,
    "registrationAllowed": False,
    "loginWithEmailAllowed": True,
    "duplicateEmailsAllowed": False,
    "resetPasswordAllowed": True,
    "editUsernameAllowed": False,
    "bruteForceProtected": True,
    "sslRequired": "external",
}, token=token)
label = "already exists" if status == 409 else f"HTTP={status}"
print(f"Realm portfolio: {label}")

# ---------------------------------------------------------------------------
# 2. OIDC client
# ---------------------------------------------------------------------------
token = get_token()
status, _, _ = api("POST", "/realms/portfolio/clients", {
    "clientId": CLIENT_ID_NAME,
    "name": "DevSecOps Portfolio App",
    "description": "OpenID Connect / OAuth2 client for the devsecops-portfolio application",
    "enabled": True,
    "protocol": "openid-connect",
    "publicClient": False,
    "standardFlowEnabled": True,
    "implicitFlowEnabled": False,
    "directAccessGrantsEnabled": True,
    "serviceAccountsEnabled": True,
    "authorizationServicesEnabled": False,
    "redirectUris": [
        "https://portfolio.local/*",
        "https://dev.portfolio.local/*",
        "https://staging.portfolio.local/*",
        "http://localhost:3000/*",
    ],
    "webOrigins": [
        "https://portfolio.local",
        "https://dev.portfolio.local",
        "https://staging.portfolio.local",
        "http://localhost:3000",
    ],
    "attributes": {
        "pkce.code.challenge.method": "S256",
        "access.token.lifespan": "300",
        "client.session.idle.timeout": "1800",
    },
}, token=token)
label = "already exists" if status == 409 else f"HTTP={status}"

token = get_token()
_, clients, _ = api("GET", f"/realms/portfolio/clients?clientId={CLIENT_ID_NAME}", token=token)
client_uuid = clients[0]["id"]
print(f"Client {CLIENT_ID_NAME}: {label}  client_uuid={client_uuid}")

token = get_token()
_, secret_body, _ = api("GET", f"/realms/portfolio/clients/{client_uuid}/client-secret", token=token)
print(f"Client secret: {secret_body.get('value')}")

# ---------------------------------------------------------------------------
# 3. Roles
# ---------------------------------------------------------------------------
for role_name, role_desc in [("app-user", "Standard application user"),
                              ("app-admin", "Application administrator")]:
    token = get_token()
    s, _, _ = api("POST", "/realms/portfolio/roles",
                  {"name": role_name, "description": role_desc}, token=token)
    label = "already exists" if s == 409 else f"HTTP={s}"
    print(f"Role {role_name}: {label}")

# ---------------------------------------------------------------------------
# 4. Test user
# ---------------------------------------------------------------------------
token = get_token()
s, _, loc = api("POST", "/realms/portfolio/users", {
    "username": "testuser",
    "email": "testuser@portfolio.local",
    "firstName": "Test",
    "lastName": "User",
    "enabled": True,
    "emailVerified": True,
    "credentials": [{"type": "password", "value": "T3stUser@2026!", "temporary": False}],
}, token=token)
label = "already exists" if s == 409 else f"HTTP={s}"

token = get_token()
_, users, _ = api("GET", "/realms/portfolio/users?username=testuser", token=token)
user_id = users[0]["id"]
print(f"User testuser: {label}  user_id={user_id}")

# Assign app-user role
token = get_token()
_, role, _ = api("GET", "/realms/portfolio/roles/app-user", token=token)
token = get_token()
s, _, _ = api("POST", f"/realms/portfolio/users/{user_id}/role-mappings/realm",
              [{"id": role["id"], "name": "app-user"}], token=token)
label = "already assigned" if s == 409 else f"HTTP={s}"
print(f"Role assignment app-user -> testuser: {label}")

# ---------------------------------------------------------------------------
# 5. Verify flows
# ---------------------------------------------------------------------------
print()

# ROPC grant
tok = oidc_post("token", {
    "client_id": CLIENT_ID_NAME,
    "client_secret": CLIENT_SECRET_VALUE,
    "username": "testuser",
    "password": "T3stUser@2026!",
    "grant_type": "password",
    "scope": "openid profile email",
})
payload = decode_jwt_payload(tok["access_token"])
print("=== ROPC Token Response ===")
print(f"token_type    : {tok['token_type']}")
print(f"expires_in    : {tok['expires_in']}s")
print(f"scope         : {tok['scope']}")
print("\n=== Access Token Claims ===")
print(f"iss           : {payload['iss']}")
print(f"sub           : {payload['sub']}")
print(f"preferred_name: {payload.get('preferred_username')}")
print(f"realm_access  : {payload.get('realm_access', {}).get('roles', [])}")
print(f"azp           : {payload.get('azp')}")

# Client Credentials grant
cc_tok = oidc_post("token", {
    "client_id": CLIENT_ID_NAME,
    "client_secret": CLIENT_SECRET_VALUE,
    "grant_type": "client_credentials",
    "scope": "openid",
})
cc_payload = decode_jwt_payload(cc_tok["access_token"])
print("\n=== Client Credentials Token Claims ===")
print(f"sub           : {cc_payload['sub']}")
print(f"preferred_name: {cc_payload.get('preferred_username')}")
print(f"azp           : {cc_payload.get('azp')}")

# Token introspection
intro = oidc_post("token/introspect", {
    "client_id": CLIENT_ID_NAME,
    "client_secret": CLIENT_SECRET_VALUE,
    "token": tok["access_token"],
})
print("\n=== Token Introspection ===")
print(f"active        : {intro['active']}")
print(f"username      : {intro.get('username')}")
print(f"client_id     : {intro.get('client_id')}")
print(f"realm_access  : {intro.get('realm_access', {}).get('roles', [])}")
