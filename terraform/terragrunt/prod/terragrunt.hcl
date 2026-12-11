include "root" {
  path = find_in_parent_folders("root.hcl")
}

inputs = {
  environment                             = "prod"
  s3_bucket_name                          = "devsecops-portfolio-tg-prod-attachments"
  s3_force_destroy                        = false
  sqs_queue_name                          = "devsecops-portfolio-tg-prod-notifications"
  sqs_message_retention_seconds           = 1209600
  sqs_visibility_timeout_seconds          = 120
  dynamodb_table_name                     = "devsecops-portfolio-tg-prod-contacts"
  dynamodb_point_in_time_recovery_enabled = true
  dynamodb_deletion_protection_enabled    = true
}

