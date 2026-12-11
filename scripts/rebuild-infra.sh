#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
export PATH="$HOME/.local/bin:$PATH"

START_TS="$(date +%s)"

echo "==> [1/4] Checking Floci S3 remote state bucket..."
if ! aws --profile floci --endpoint-url http://localhost:4566 s3api head-bucket --bucket devsecops-terraform-state >/dev/null 2>&1; then
  aws --profile floci --endpoint-url http://localhost:4566 s3 mb s3://devsecops-terraform-state
fi

echo "==> [2/4] Initializing Terraform automation stack..."
terraform -chdir="${ROOT_DIR}/terraform/automation" init -input=false

echo "==> [3/4] Provisioning infrastructure with Terraform..."
terraform -chdir="${ROOT_DIR}/terraform/automation" apply -auto-approve

echo "==> [4/4] Configuring server and deploying Docker/K3s workload with Ansible..."
ansible-playbook \
  -i "${ROOT_DIR}/ansible/inventory.terraform.ini" \
  "${ROOT_DIR}/ansible/playbooks/terraform-k3s-docker.yml"

HTTP_CODE="$(curl -fsS -o /dev/null -w "%{http_code}" http://127.0.0.1:18080)"
END_TS="$(date +%s)"

echo "==> Rebuild complete: HTTP ${HTTP_CODE} on http://127.0.0.1:18080 in $((END_TS - START_TS))s."

