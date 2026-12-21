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
  default     = "prod"
}

variable "s3_bucket_name" {
  description = "S3 bucket name for production contact attachments"
  type        = string
  default     = "devsecops-portfolio-prod-attachments"
}

variable "s3_force_destroy" {
  description = "Prevent accidental destruction of non-empty S3 buckets in prod"
  type        = bool
  default     = false
}

variable "sqs_queue_name" {
  description = "SQS queue name for production contact notifications"
  type        = string
  default     = "devsecops-portfolio-prod-notifications"
}

variable "sqs_message_retention_seconds" {
  description = "Message retention period in seconds (14 days for prod)"
  type        = number
  default     = 1209600
}

variable "sqs_visibility_timeout_seconds" {
  description = "Visibility timeout in seconds for prod"
  type        = number
  default     = 120
}

variable "dynamodb_table_name" {
  description = "DynamoDB table name for production contacts"
  type        = string
  default     = "devsecops-portfolio-prod-contacts"
}

variable "dynamodb_billing_mode" {
  description = "DynamoDB billing mode"
  type        = string
  default     = "PAY_PER_REQUEST"
}

variable "dynamodb_point_in_time_recovery_enabled" {
  description = "Enable DynamoDB PITR in prod"
  type        = bool
  default     = true
}

variable "dynamodb_deletion_protection_enabled" {
  description = "Enable DynamoDB deletion protection in prod"
  type        = bool
  default     = true
}

