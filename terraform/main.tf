locals {
  common_tags = {
    Project     = var.project_name
    Environment = var.environment
    ManagedBy   = "Terraform"
  }
}

resource "aws_s3_bucket" "attachments" {
  bucket        = var.s3_bucket_name
  force_destroy = true
  tags          = local.common_tags
}

resource "aws_sqs_queue" "notifications" {
  name = var.sqs_queue_name
  tags = local.common_tags
}

resource "aws_dynamodb_table" "contacts" {
  name         = var.dynamodb_table_name
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "id"

  attribute {
    name = "id"
    type = "S"
  }

  tags = local.common_tags
}

