locals {
  common_tags = {
    Project     = var.project_name
    Environment = var.environment
    ManagedBy   = "Terraform"
  }
}

module "storage" {
  source = "../storage"

  bucket_name   = var.s3_bucket_name
  force_destroy = var.s3_force_destroy
  tags          = local.common_tags
}

module "notifications" {
  source = "../notifications"

  queue_name                 = var.sqs_queue_name
  message_retention_seconds  = var.sqs_message_retention_seconds
  visibility_timeout_seconds = var.sqs_visibility_timeout_seconds
  tags                       = local.common_tags
}

module "database" {
  source = "../database"

  table_name                     = var.dynamodb_table_name
  billing_mode                   = var.dynamodb_billing_mode
  point_in_time_recovery_enabled = var.dynamodb_point_in_time_recovery_enabled
  deletion_protection_enabled    = var.dynamodb_deletion_protection_enabled
  tags                           = local.common_tags
}

