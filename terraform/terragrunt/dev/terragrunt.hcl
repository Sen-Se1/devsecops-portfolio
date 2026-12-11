include "root" {
  path = find_in_parent_folders("root.hcl")
}

inputs = {
  environment                             = "dev"
  s3_bucket_name                          = "devsecops-portfolio-tg-dev-attachments"
  s3_force_destroy                        = true
  sqs_queue_name                          = "devsecops-portfolio-tg-dev-notifications"
  sqs_message_retention_seconds           = 86400
  sqs_visibility_timeout_seconds          = 30
  dynamodb_table_name                     = "devsecops-portfolio-tg-dev-contacts"
  dynamodb_point_in_time_recovery_enabled = false
  dynamodb_deletion_protection_enabled    = false
}

