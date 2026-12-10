variable "aws_region" {
  description = "AWS region emulated locally by Floci"
  type        = string
  default     = "us-east-1"
}

variable "floci_endpoint" {
  description = "Base URL of the local Floci endpoint"
  type        = string
  default     = "http://localhost:4566"
}

variable "aws_access_key" {
  description = "Dummy AWS access key for Floci local emulation"
  type        = string
  default     = "test"
}

variable "aws_secret_key" {
  description = "Dummy AWS secret key for Floci local emulation"
  type        = string
  default     = "test"
}

variable "project_name" {
  description = "Project identifier used for resource tagging"
  type        = string
  default     = "devsecops-portfolio"
}

variable "environment" {
  description = "Target environment name"
  type        = string
  default     = "staging"
}

variable "s3_bucket_name" {
  description = "S3 bucket name for staging contact attachments"
  type        = string
  default     = "devsecops-portfolio-staging-attachments"
}

variable "s3_force_destroy" {
  description = "Allow destroying non-empty S3 buckets in staging"
  type        = bool
  default     = true
}

variable "sqs_queue_name" {
  description = "SQS queue name for staging contact notifications"
  type        = string
  default     = "devsecops-portfolio-staging-notifications"
}

variable "sqs_message_retention_seconds" {
  description = "Message retention period in seconds (4 days for staging)"
  type        = number
  default     = 345600
}

variable "sqs_visibility_timeout_seconds" {
  description = "Visibility timeout in seconds for staging"
  type        = number
  default     = 60
}

variable "dynamodb_table_name" {
  description = "DynamoDB table name for staging contacts"
  type        = string
  default     = "devsecops-portfolio-staging-contacts"
}

variable "dynamodb_billing_mode" {
  description = "DynamoDB billing mode"
  type        = string
  default     = "PAY_PER_REQUEST"
}

variable "dynamodb_point_in_time_recovery_enabled" {
  description = "Enable DynamoDB PITR in staging"
  type        = bool
  default     = true
}

variable "dynamodb_deletion_protection_enabled" {
  description = "Disable DynamoDB deletion protection in staging"
  type        = bool
  default     = false
}

