variable "table_name" {
  description = "Name of the DynamoDB table"
  type        = string
}

variable "billing_mode" {
  description = "DynamoDB billing mode (PAY_PER_REQUEST or PROVISIONED)"
  type        = string
  default     = "PAY_PER_REQUEST"
}

variable "hash_key" {
  description = "Partition key attribute name"
  type        = string
  default     = "id"
}

variable "hash_key_type" {
  description = "Partition key attribute type (S, N, or B)"
  type        = string
  default     = "S"
}

variable "point_in_time_recovery_enabled" {
  description = "Enable DynamoDB point-in-time recovery"
  type        = bool
  default     = false
}

variable "deletion_protection_enabled" {
  description = "Enable DynamoDB deletion protection"
  type        = bool
  default     = false
}

variable "tags" {
  description = "Tags applied to the DynamoDB table"
  type        = map(string)
  default     = {}
}

