#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export PATH="$HOME/.local/bin:$PATH"

START_TS="$(date +%s)"

echo "==> [1/2] Removing Ansible-managed Docker workload container..."
docker rm -f devsecops-auto-web >/dev/null 2>&1 || true

echo "==> [2/2] Destroying Terraform-managed infrastructure..."
terraform -chdir="${ROOT_DIR}/terraform/automation" destroy -auto-approve

END_TS="$(date +%s)"
echo "==> Infrastructure destroyed cleanly in $((END_TS - START_TS))s."

