module "portfolio_stack" {
  source = "../modules/portfolio_stack"

  project_name = var.project_name
  environment  = var.environment

  s3_bucket_name   = "devsecops-portfolio-auto-attachments"
  s3_force_destroy = true

  sqs_queue_name                 = "devsecops-portfolio-auto-notifications"
  sqs_message_retention_seconds  = 86400
  sqs_visibility_timeout_seconds = 30

  dynamodb_table_name                     = "devsecops-portfolio-auto-contacts"
  dynamodb_billing_mode                   = "PAY_PER_REQUEST"
  dynamodb_point_in_time_recovery_enabled = false
  dynamodb_deletion_protection_enabled    = false
}

resource "docker_network" "infra" {
  name = var.docker_network_name
}

resource "docker_image" "ubuntu" {
  name         = "ubuntu:24.04"
  keep_locally = true
}

resource "docker_container" "app_server" {
  name       = var.server_container_name
  image      = docker_image.ubuntu.image_id
  command    = ["sleep", "infinity"]
  must_run   = true
  user       = "0:0"
  privileged = false

  networks_advanced {
    name = docker_network.infra.name
  }

  labels {
    label = "project"
    value = var.project_name
  }

  labels {
    label = "managed_by"
    value = "Terraform"
  }
}

resource "local_file" "ansible_inventory" {
  filename        = "${path.module}/../../ansible/inventory.terraform.ini"
  file_permission = "0644"
  content         = <<-EOF
[terraform_servers]
${docker_container.app_server.name} ansible_connection=community.docker.docker ansible_user=root
EOF
}

resource "local_file" "ansible_vars" {
  filename        = "${path.module}/../../ansible/group_vars/terraform_vars.yml"
  file_permission = "0644"
  content         = <<-EOF
---
project_name: "${var.project_name}"
target_environment: "${var.environment}"
docker_network_name: "${docker_network.infra.name}"
server_container_name: "${docker_container.app_server.name}"
floci_endpoint: "${var.floci_endpoint}"
s3_bucket_name: "${module.portfolio_stack.s3_bucket_name}"
sqs_queue_url: "${module.portfolio_stack.sqs_queue_url}"
dynamodb_table_name: "${module.portfolio_stack.dynamodb_table_name}"
EOF
}
