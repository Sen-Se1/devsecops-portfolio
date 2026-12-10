module "portfolio_stack" {
  source = "../../modules/portfolio_stack"

  project_name = var.project_name
  environment  = var.environment

  s3_bucket_name   = var.s3_bucket_name
  s3_force_destroy = var.s3_force_destroy

  sqs_queue_name                 = var.sqs_queue_name
  sqs_message_retention_seconds  = var.sqs_message_retention_seconds
  sqs_visibility_timeout_seconds = var.sqs_visibility_timeout_seconds

  dynamodb_table_name                     = var.dynamodb_table_name
  dynamodb_billing_mode                   = var.dynamodb_billing_mode
  dynamodb_point_in_time_recovery_enabled = var.dynamodb_point_in_time_recovery_enabled
  dynamodb_deletion_protection_enabled    = var.dynamodb_deletion_protection_enabled
}
