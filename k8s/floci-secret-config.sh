#!/usr/bin/env bash
# Creates (or updates) the secret consumed by External Secrets Operator from
# Floci's Secrets Manager emulator (task 182).
#
# The Floci image does not ship a shell or the AWS CLI, so the script opens a
# short-lived port-forward and talks to the emulator from the host.
set -euo pipefail

NAMESPACE="floci"
SERVICE="floci"
PORT="4566"
SECRET_NAME="devsecops-portfolio/floci"
PF_LOG="/tmp/floci-port-forward.log"

cleanup() {
  if [[ -n "${PF_PID:-}" ]] && kill -0 "$PF_PID" 2>/dev/null; then
    kill "$PF_PID" 2>/dev/null || true
    wait "$PF_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT

echo "▶ Opening port-forward to ${SERVICE}.${NAMESPACE}:${PORT} ..."
kubectl port-forward -n "$NAMESPACE" "svc/${SERVICE}" "${PORT}:${PORT}" >"$PF_LOG" 2>&1 &
PF_PID=$!

for _ in $(seq 1 40); do
  if curl -fsS "http://127.0.0.1:${PORT}/_localstack/health" >/dev/null 2>&1; then
    break
  fi
  sleep 0.5
done

echo "▶ Upserting Secrets Manager secret ${SECRET_NAME} ..."
SECRET_STRING='{"FLOCI_ENABLED":"true","FLOCI_ENDPOINT":"http://floci.floci.svc.cluster.local:4566","AWS_REGION":"us-east-1","FLOCI_S3_BUCKET":"devsecops-portfolio-bucket","FLOCI_SQS_QUEUE_NAME":"contact-notifications"}'

export AWS_ACCESS_KEY_ID="test"
export AWS_SECRET_ACCESS_KEY="test"
export AWS_DEFAULT_REGION="us-east-1"

if ! aws --endpoint-url "http://127.0.0.1:${PORT}" secretsmanager create-secret \
    --name "$SECRET_NAME" \
    --description "Runtime configuration synced by External Secrets Operator" \
    --secret-string "$SECRET_STRING" >/dev/null 2>&1; then
  aws --endpoint-url "http://127.0.0.1:${PORT}" secretsmanager put-secret-value \
    --secret-id "$SECRET_NAME" \
    --secret-string "$SECRET_STRING" >/dev/null
  echo "✓ Existing secret updated"
else
  echo "✓ Secret created"
fi

echo "▶ Secret metadata:"
aws --endpoint-url "http://127.0.0.1:${PORT}" secretsmanager describe-secret \
  --secret-id "$SECRET_NAME" \
  --query '{Name:Name,ARN:ARN,VersionIdsToStages:VersionIdsToStages}' \
  --output json
