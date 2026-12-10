output "s3_bucket_name" {
  description = "Name of the S3 bucket managed by the storage module"
  value       = module.storage.bucket_name
}

output "s3_bucket_arn" {
  description = "ARN of the S3 bucket managed by the storage module"
  value       = module.storage.bucket_arn
}

output "sqs_queue_url" {
  description = "URL of the SQS queue managed by the notifications module"
  value       = module.notifications.queue_url
}

output "sqs_queue_arn" {
  description = "ARN of the SQS queue managed by the notifications module"
  value       = module.notifications.queue_arn
}

output "dynamodb_table_name" {
  description = "Name of the DynamoDB table managed by the database module"
  value       = module.database.table_name
}

output "dynamodb_table_arn" {
  description = "ARN of the DynamoDB table managed by the database module"
  value       = module.database.table_arn
}

