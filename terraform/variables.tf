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

variable "sqs_queue_name" {
  description = "SQS queue name for contact notifications"
  type        = string
  default     = "contact-notifications-tf"
}

variable "dynamodb_table_name" {
  description = "DynamoDB table name for portfolio contacts"
  type        = string
  default     = "devsecops-contacts-tf"
}

