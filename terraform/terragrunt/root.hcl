locals {
  floci_endpoint = "http://localhost:4566"
  aws_region     = "us-east-1"
  project_name   = "devsecops-portfolio"
}

terraform {
  source = "${get_repo_root()}/terraform/modules//portfolio_stack"
}

generate "provider" {
  path      = "providers_override.tf"
  if_exists = "overwrite_terragrunt"
  contents  = <<-EOF
    terraform {
      required_version = ">= 1.10.0"

      required_providers {
        aws = {
          source  = "hashicorp/aws"
          version = "~> 5.0"
        }
      }
    }

    provider "aws" {
      region                      = "${local.aws_region}"
      access_key                  = "test"
      secret_key                  = "test"
      s3_use_path_style           = true
      skip_credentials_validation = true
      skip_metadata_api_check     = true
      skip_requesting_account_id  = true

      endpoints {
        cloudwatch     = "${local.floci_endpoint}"
        dynamodb       = "${local.floci_endpoint}"
        iam            = "${local.floci_endpoint}"
        kms            = "${local.floci_endpoint}"
        lambda         = "${local.floci_endpoint}"
        logs           = "${local.floci_endpoint}"
        s3             = "${local.floci_endpoint}"
        secretsmanager = "${local.floci_endpoint}"
        sns            = "${local.floci_endpoint}"
        sqs            = "${local.floci_endpoint}"
        sts            = "${local.floci_endpoint}"
      }
    }
  EOF
}

remote_state {
  backend = "s3"
  generate = {
    path      = "backend.tf"
    if_exists = "overwrite_terragrunt"
  }
  config = {
    bucket                             = "devsecops-terraform-state"
    key                                = "terragrunt/${path_relative_to_include()}/terraform.tfstate"
    region                             = local.aws_region
    access_key                         = "test"
    secret_key                         = "test"
    use_path_style                     = true
    use_lockfile                       = true
    skip_credentials_validation        = true
    skip_metadata_api_check            = true
    skip_requesting_account_id         = true
    skip_region_validation             = true
    skip_s3_checksum                   = true
    skip_bucket_versioning             = true
    skip_bucket_ssencryption           = true
    skip_bucket_root_access            = true
    skip_bucket_enforced_tls           = true
    skip_bucket_public_access_blocking = true

    endpoints = {
      s3 = local.floci_endpoint
    }
  }
}

inputs = {
  project_name          = local.project_name
  dynamodb_billing_mode = "PAY_PER_REQUEST"
}

