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
  default     = "local"
}

variable "s3_bucket_name" {
  description = "S3 bucket name for portfolio contact attachments"
  type        = string
  default     = "devsecops-portfolio-tf-bucket"
}

variable "s3_force_destroy" {
  description = "Allow destroying non-empty S3 buckets"
  type        = bool
  default     = true
}

variable "sqs_queue_name" {
  description = "SQS queue name for contact notifications"
  type        = string
  default     = "contact-notifications-tf"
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
  default     = "devsecops-contacts-tf"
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
