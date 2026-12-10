output "floci_endpoint" {
  description = "Floci endpoint configured for the AWS provider"
  value       = var.floci_endpoint
}

output "s3_bucket_name" {
  description = "Name of the S3 bucket managed by Terraform"
  value       = aws_s3_bucket.attachments.bucket
}

output "s3_bucket_arn" {
  description = "ARN of the S3 bucket managed by Terraform"
  value       = aws_s3_bucket.attachments.arn
}

output "sqs_queue_url" {
  description = "URL of the SQS notification queue"
  value       = aws_sqs_queue.notifications.url
}

output "sqs_queue_arn" {
  description = "ARN of the SQS notification queue"
  value       = aws_sqs_queue.notifications.arn
}

output "dynamodb_table_name" {
  description = "Name of the DynamoDB contacts table"
  value       = aws_dynamodb_table.contacts.name
}

output "dynamodb_table_arn" {
  description = "ARN of the DynamoDB contacts table"
  value       = aws_dynamodb_table.contacts.arn
}

