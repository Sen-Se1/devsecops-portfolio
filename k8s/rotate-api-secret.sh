#!/usr/bin/env bash
# Task 184 — rotate a Vault-held credential and verify the refresh chain:
#
#   Vault KV -> ExternalSecret (<= refreshInterval) -> Kubernetes Secret
#            -> Reloader rolling restart -> new API pods read the new value.
set -euo pipefail

NAMESPACE="devsecops-portfolio"
VAULT_NAMESPACE="vault"
VAULT_POD="vault-0"
EXTERNAL_SECRET="api-secret"
K8S_SECRET="api-secret"
DEPLOYMENT="api"
KEY="AWS_SECRET_ACCESS_KEY"
NEW_VALUE="${1:-rotated-$(date +%Y%m%d%H%M%S)}"

vault_exec() {
  kubectl exec -n "$VAULT_NAMESPACE" "$VAULT_POD" -- \
    sh -c "VAULT_ADDR=http://127.0.0.1:8200 VAULT_TOKEN=root vault $*"
}

echo "▶ Current Vault value:"
vault_exec "kv get -field=$KEY secret/devsecops-portfolio/api"

echo ""
echo "▶ Rotating ${KEY} in Vault ..."
vault_exec "kv patch secret/devsecops-portfolio/api ${KEY}=${NEW_VALUE}"

echo ""
echo "▶ New Vault version:"
vault_exec "kv metadata get secret/devsecops-portfolio/api" | grep -E 'version|created_time' | head -4

echo ""
echo "▶ Waiting for External Secrets Operator to refresh (refreshInterval: 1m) ..."
for _ in $(seq 1 90); do
  STATUS=$(kubectl get externalsecret "$EXTERNAL_SECRET" -n "$NAMESPACE" \
    -o jsonpath='{.status.conditions[?(@.type=="Ready")].reason}' 2>/dev/null || true)
  REFRESH=$(kubectl get externalsecret "$EXTERNAL_SECRET" -n "$NAMESPACE" \
    -o jsonpath='{.status.refreshTime}' 2>/dev/null || true)
  SECRET_VALUE=$(kubectl get secret "$K8S_SECRET" -n "$NAMESPACE" \
    -o jsonpath="{.data.${KEY}}" 2>/dev/null | base64 -d 2>/dev/null || true)
  if [[ "$SECRET_VALUE" == "$NEW_VALUE" ]]; then
    echo "✓ ESO synced at ${REFRESH} (status: ${STATUS})"
    break
  fi
  sleep 2
done

if [[ "${SECRET_VALUE:-}" != "$NEW_VALUE" ]]; then
  echo "✗ Kubernetes Secret was not refreshed in time" >&2
  exit 1
fi

echo ""
echo "▶ Waiting for Reloader to roll the API Deployment ..."
for _ in $(seq 1 90); do
  PODS=$(kubectl get pods -n "$NAMESPACE" -l app=api -o json | python3 -c '
import json, sys
items = json.load(sys.stdin)["items"]
active = [i for i in items if not i["metadata"].get("deletionTimestamp")]
print(",".join(sorted(i["metadata"]["name"] for i in active)))
')
  ALL_NEW=true
  for pod in ${PODS//,/ }; do
    VALUE=$(kubectl exec -n "$NAMESPACE" "$pod" -- printenv "$KEY" 2>/dev/null || true)
    if [[ "$VALUE" != "$NEW_VALUE" ]]; then
      ALL_NEW=false
      break
    fi
  done
  if [[ -n "$PODS" && "$ALL_NEW" == "true" ]]; then
    echo "✓ Reloader restarted the API pods; pods now report the rotated value:"
    kubectl get pods -n "$NAMESPACE" -l app=api
    echo ""
    echo "  Pods: ${PODS}"
    echo "  ${KEY}=${NEW_VALUE}"
    exit 0
  fi
  sleep 2
done

echo "✗ API pods did not pick up the rotated value in time" >&2
exit 1
