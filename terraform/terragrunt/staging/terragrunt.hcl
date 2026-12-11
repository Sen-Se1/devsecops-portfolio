include "root" {
  path = find_in_parent_folders("root.hcl")
}

inputs = {
  environment                             = "staging"
  s3_bucket_name                          = "devsecops-portfolio-tg-staging-attachments"
  s3_force_destroy                        = true
  sqs_queue_name                          = "devsecops-portfolio-tg-staging-notifications"
  sqs_message_retention_seconds           = 345600
  sqs_visibility_timeout_seconds          = 60
  dynamodb_table_name                     = "devsecops-portfolio-tg-staging-contacts"
  dynamodb_point_in_time_recovery_enabled = true
  dynamodb_deletion_protection_enabled    = false
}

