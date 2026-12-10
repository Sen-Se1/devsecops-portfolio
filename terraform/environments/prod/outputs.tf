output "environment" {
  description = "Active Terraform environment"
  value       = var.environment
}

output "floci_endpoint" {
  description = "Floci endpoint configured for this environment"
  value       = var.floci_endpoint
}

output "s3_bucket_name" {
  description = "Name of the S3 bucket"
  value       = module.portfolio_stack.s3_bucket_name
}

output "s3_bucket_arn" {
  description = "ARN of the S3 bucket"
  value       = module.portfolio_stack.s3_bucket_arn
}

output "sqs_queue_url" {
  description = "URL of the SQS queue"
  value       = module.portfolio_stack.sqs_queue_url
}

output "sqs_queue_arn" {
  description = "ARN of the SQS queue"
  value       = module.portfolio_stack.sqs_queue_arn
}

output "dynamodb_table_name" {
  description = "Name of the DynamoDB table"
  value       = module.portfolio_stack.dynamodb_table_name
}

output "dynamodb_table_arn" {
  description = "ARN of the DynamoDB table"
  value       = module.portfolio_stack.dynamodb_table_arn
}

