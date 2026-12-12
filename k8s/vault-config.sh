#!/bin/bash
# ─────────────────────────────────────────────────────────────
# vault-config.sh — idempotent Vault configuration script
#
# Runs inside the vault-0 pod (or against $VAULT_ADDR externally).
# Configures:
#   1. KV-v2 secrets engine at secret/
#   2. API credentials stored at secret/devsecops-portfolio/api
#   3. PostgreSQL credentials at secret/devsecops-portfolio/postgres
#   4. Kubernetes auth method bound to portfolio-sa
#   5. Least-privilege policy for the API service account
# ─────────────────────────────────────────────────────────────
set -euo pipefail

export VAULT_ADDR="${VAULT_ADDR:-http://127.0.0.1:8200}"
export VAULT_TOKEN="${VAULT_TOKEN:-root}"

echo "▶ Vault address : $VAULT_ADDR"
echo "▶ Vault status  :"
vault status | grep -E "Initialized|Sealed|Version"
echo ""

# ── 1. KV-v2 secrets engine ───────────────────────────────────
# Already enabled in dev mode at secret/ — skip if present
vault secrets list | grep -q "^secret/" && echo "✓ KV-v2 at secret/ already enabled" || \
  vault secrets enable -path=secret kv-v2

# ── 2. Store API credentials ──────────────────────────────────
echo "▶ Writing API secrets to secret/devsecops-portfolio/api ..."
vault kv put secret/devsecops-portfolio/api \
  NODE_ENV="production" \
  AWS_ACCESS_KEY_ID="AKIAIOSFODNN7EXAMPLE" \
  AWS_SECRET_ACCESS_KEY="wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"

echo "✓ API secrets stored"

# ── 3. Store PostgreSQL credentials ───────────────────────────
echo "▶ Writing PostgreSQL secrets to secret/devsecops-portfolio/postgres ..."
vault kv put secret/devsecops-portfolio/postgres \
  POSTGRES_USER="portfolio" \
  POSTGRES_PASSWORD="portfolio_pass" \
  POSTGRES_DB="portfolio" \
  DATABASE_URL="postgresql://portfolio:portfolio_pass@postgres:5432/portfolio"

echo "✓ PostgreSQL secrets stored"

# ── 4. Kubernetes auth method ─────────────────────────────────
vault auth list | grep -q "^kubernetes/" && echo "✓ Kubernetes auth already enabled" || \
  vault auth enable kubernetes

echo "▶ Configuring Kubernetes auth method ..."
vault write auth/kubernetes/config \
  kubernetes_host="https://kubernetes.default.svc.cluster.local:443"

echo "✓ Kubernetes auth configured"

# ── 5. Least-privilege policy ─────────────────────────────────
echo "▶ Writing policy devsecops-portfolio-api ..."
vault policy write devsecops-portfolio-api - <<'POLICY'
# Allow the API service account to read its credentials
path "secret/data/devsecops-portfolio/api" {
  capabilities = ["read"]
}
# Allow reading PostgreSQL credentials
path "secret/data/devsecops-portfolio/postgres" {
  capabilities = ["read"]
}
# Allow listing secret paths (needed for health checks)
path "secret/metadata/devsecops-portfolio/*" {
  capabilities = ["list"]
}
POLICY

echo "✓ Policy written"

# ── 6. Kubernetes role binding ────────────────────────────────
echo "▶ Creating Kubernetes auth role devsecops-portfolio-api ..."
vault write auth/kubernetes/role/devsecops-portfolio-api \
  bound_service_account_names="portfolio-sa" \
  bound_service_account_namespaces="devsecops-portfolio" \
  policies="devsecops-portfolio-api" \
  ttl="1h"

echo "✓ Kubernetes role bound to portfolio-sa"
echo ""
echo "═══ Configuration complete ═══"
vault kv list secret/devsecops-portfolio/
