#!/bin/bash
# ─────────────────────────────────────────────────────────────
# vault-config.sh — idempotent Vault configuration script
#
# Usage (from the repo root on any machine with kubectl):
#   chmod +x k8s/vault-config.sh
#   k8s/vault-config.sh
#
# Copies a self-contained script into vault-0 and executes it
# there, where the vault CLI is available.
# No vault CLI installation required on the host.
# ─────────────────────────────────────────────────────────────
set -euo pipefail

VAULT_NAMESPACE="vault"
VAULT_POD="vault-0"

echo "▶ Checking ${VAULT_POD} pod ..."
kubectl get pod "$VAULT_POD" -n "$VAULT_NAMESPACE" --no-headers \
  | awk '{print "  pod status: "$3}'

# Write the inner script to a temp file, copy it into the pod, then run it
INNER_SCRIPT=$(mktemp /tmp/vault-inner-XXXX.sh)
trap "rm -f $INNER_SCRIPT" EXIT

cat > "$INNER_SCRIPT" << 'INNER'
#!/bin/sh
set -e
export VAULT_ADDR="http://127.0.0.1:8200"
export VAULT_TOKEN="root"

echo ""
echo "▶ Vault status:"
vault status | grep -E "Initialized|Sealed|Version"
echo ""

# 1. KV-v2 secrets engine (already enabled in dev mode)
vault secrets list | grep -q "^secret/" \
  && echo "✓ KV-v2 at secret/ already enabled" \
  || vault secrets enable -path=secret kv-v2

# 2. API credentials
echo "▶ Writing secret/devsecops-portfolio/api ..."
vault kv put secret/devsecops-portfolio/api \
  NODE_ENV="production" \
  AWS_ACCESS_KEY_ID="AKIAIOSFODNN7EXAMPLE" \
  AWS_SECRET_ACCESS_KEY="wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY"
echo "✓ API secrets stored"

# 3. PostgreSQL credentials
echo "▶ Writing secret/devsecops-portfolio/postgres ..."
vault kv put secret/devsecops-portfolio/postgres \
  POSTGRES_USER="portfolio" \
  POSTGRES_PASSWORD="portfolio_pass" \
  POSTGRES_DB="portfolio" \
  DATABASE_URL="postgresql://portfolio:portfolio_pass@postgres:5432/portfolio"
echo "✓ PostgreSQL secrets stored"

# 4. Kubernetes auth method
vault auth list | grep -q "^kubernetes/" \
  && echo "✓ Kubernetes auth already enabled" \
  || vault auth enable kubernetes

echo "▶ Configuring Kubernetes auth ..."
vault write auth/kubernetes/config \
  kubernetes_host="https://kubernetes.default.svc.cluster.local:443"
echo "✓ Kubernetes auth configured"

# 5. Least-privilege policy
echo "▶ Writing policy devsecops-portfolio-api ..."
vault policy write devsecops-portfolio-api - << 'POLICY'
path "secret/data/devsecops-portfolio/api" {
  capabilities = ["read"]
}
path "secret/data/devsecops-portfolio/postgres" {
  capabilities = ["read"]
}
path "secret/metadata/devsecops-portfolio/*" {
  capabilities = ["list"]
}
POLICY
echo "✓ Policy written"

# 6. Kubernetes role binding
echo "▶ Creating Kubernetes auth role ..."
vault write auth/kubernetes/role/devsecops-portfolio-api \
  bound_service_account_names="portfolio-sa" \
  bound_service_account_namespaces="devsecops-portfolio" \
  policies="devsecops-portfolio-api" \
  ttl="1h"
echo "✓ Kubernetes role bound to portfolio-sa"

echo ""
echo "═══ Configuration complete ═══"
vault kv list secret/devsecops-portfolio/
INNER

echo "▶ Copying script into ${VAULT_POD} ..."
kubectl cp "$INNER_SCRIPT" "${VAULT_NAMESPACE}/${VAULT_POD}:/tmp/vault-config-inner.sh"

echo "▶ Running configuration inside ${VAULT_POD} ..."
kubectl exec -n "$VAULT_NAMESPACE" "$VAULT_POD" -- sh /tmp/vault-config-inner.sh

kubectl exec -n "$VAULT_NAMESPACE" "$VAULT_POD" -- rm -f /tmp/vault-config-inner.sh
