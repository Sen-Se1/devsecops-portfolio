variable "project_name" {
  description = "Project identifier used for resource tagging"
  type        = string
}

variable "environment" {
  description = "Target environment name (e.g., dev, staging, prod)"
  type        = string
}

variable "s3_bucket_name" {
  description = "S3 bucket name for portfolio contact attachments"
  type        = string
}

variable "s3_force_destroy" {
  description = "Allow destroying non-empty S3 buckets"
  type        = bool
  default     = true
}

variable "sqs_queue_name" {
  description = "SQS queue name for contact notifications"
  type        = string
}

variable "sqs_message_retention_seconds" {
  description = "Number of seconds SQS retains messages"
  type        = number
  default     = 345600
}

variable "sqs_visibility_timeout_seconds" {
  description = "Visibility timeout for the SQS queue in seconds"
  type        = number
  default     = 30
}

variable "dynamodb_table_name" {
  description = "DynamoDB table name for portfolio contacts"
  type        = string
}

variable "dynamodb_billing_mode" {
  description = "DynamoDB billing mode (PAY_PER_REQUEST or PROVISIONED)"
  type        = string
  default     = "PAY_PER_REQUEST"
}

variable "dynamodb_point_in_time_recovery_enabled" {
  description = "Enable DynamoDB point-in-time recovery"
  type        = bool
  default     = false
}

variable "dynamodb_deletion_protection_enabled" {
  description = "Enable DynamoDB deletion protection"
  type        = bool
  default     = false
}

