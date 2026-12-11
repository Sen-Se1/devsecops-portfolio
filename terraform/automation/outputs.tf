output "server_container_name" {
  description = "Name of the managed server container provisioned by Terraform"
  value       = docker_container.app_server.name
}

output "docker_network_name" {
  description = "Docker network provisioned by Terraform"
  value       = docker_network.infra.name
}

output "s3_bucket_name" {
  description = "S3 bucket provisioned in Floci"
  value       = module.portfolio_stack.s3_bucket_name
}

output "sqs_queue_url" {
  description = "SQS queue provisioned in Floci"
  value       = module.portfolio_stack.sqs_queue_url
}

output "dynamodb_table_name" {
  description = "DynamoDB table provisioned in Floci"
  value       = module.portfolio_stack.dynamodb_table_name
}

