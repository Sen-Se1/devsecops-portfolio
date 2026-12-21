variable "queue_name" {
  description = "Name of the SQS queue"
  type        = string
}

variable "message_retention_seconds" {
  description = "Number of seconds Amazon SQS retains a message"
  type        = number
  default     = 345600
}

variable "visibility_timeout_seconds" {
  description = "Visibility timeout for the queue in seconds"
  type        = number
  default     = 30
}

variable "tags" {
  description = "Tags applied to the SQS queue"
  type        = map(string)
  default     = {}
}

