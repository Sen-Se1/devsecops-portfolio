# DevSecOps Portfolio

## XXII. Local cloud with Floci

### 106. Install and Start Floci

Floci is an open-source local AWS emulator that allows us to run and test AWS services locally without requiring a real AWS account.

#### 1. Start Floci Container

Run the following command to download and start Floci:

```bash
docker run -d --name floci -p 4566:4566 floci/floci
```

#### 2. Verify Container Status

Execute:

```bash
docker ps
```

Expected output (example):

```text
CONTAINER ID   IMAGE         COMMAND       CREATED        STATUS        PORTS                    NAMES
<container-id> floci/floci   ...           ...            Up ...        0.0.0.0:4566->4566/tcp   floci
```

The container should have an `Up` status and port `4566` should be accessible.

#### 3. Floci Endpoint

```text
http://localhost:4566
```

**Result:** Floci is running successfully as a Docker container and is ready for local AWS service testing.

### 108. Create a Local S3 Bucket

An Amazon S3 bucket was created locally using AWS CLI and Floci.

#### 1. Create Bucket

```bash
aws --profile floci \
  --endpoint-url http://localhost:4566 \
  s3 mb s3://devsecops-portfolio-bucket
```

#### 2. Verify Bucket

```bash
aws --profile floci \
  --endpoint-url http://localhost:4566 \
  s3 ls
```

#### 3. Result

```text
2026-12-08 11:53:47 devsecops-portfolio-bucket
```

Paste the actual output of `aws s3 ls` here.

#### Conclusion

The S3 bucket `devsecops-portfolio-bucket` was created successfully in the local Floci environment without using real AWS infrastructure.

### 109. Upload and Download Files Using S3

In this activity, a test file was uploaded to the local S3 bucket using AWS CLI and then downloaded to verify file storage and retrieval.

#### 1. Create a Test File

```bash
mkdir -p floci/test-files

echo "Hello from Floci S3 - DevSecOps Portfolio!" \
  > floci/test-files/test.txt
```

#### 2. Upload File to S3

```bash
aws --profile floci \
  --endpoint-url http://localhost:4566 \
  s3 cp floci/test-files/test.txt \
  s3://devsecops-portfolio-bucket/test.txt
```

#### 3. List Bucket Contents

```bash
aws --profile floci \
  --endpoint-url http://localhost:4566 \
  s3 ls s3://devsecops-portfolio-bucket/
```

#### 4. Download File from S3

```bash
mkdir -p floci/downloads

aws --profile floci \
  --endpoint-url http://localhost:4566 \
  s3 cp s3://devsecops-portfolio-bucket/test.txt \
  floci/downloads/test.txt
```

#### 5. Verify File Integrity

```bash
cat floci/downloads/test.txt

diff floci/test-files/test.txt floci/downloads/test.txt
```

#### Result

The test file was uploaded successfully to the local S3 bucket and downloaded again using AWS CLI.

The downloaded file was compared with the original file to verify that the content was preserved.

### 110. Create and Test a Local SQS Queue

In this activity, Amazon SQS was configured locally using Floci. A message queue was created, a test message was sent, and the message was retrieved using AWS CLI.

#### 1. Create SQS Queue

```bash
aws --profile floci \
  --endpoint-url http://localhost:4566 \
  sqs create-queue \
  --queue-name devsecops-notifications
```

#### 2. Get Queue URL

```bash
aws --profile floci \
  --endpoint-url http://localhost:4566 \
  sqs get-queue-url \
  --queue-name devsecops-notifications
```

#### 3. Send Test Message

```bash
aws --profile floci \
  --endpoint-url http://localhost:4566 \
  sqs send-message \
  --queue-url http://localhost:4566/000000000000/devsecops-notifications \
  --message-body "Hello from DevSecOps Portfolio - Floci SQS test!"
```

#### 4. Receive Message

```bash
aws --profile floci \
  --endpoint-url http://localhost:4566 \
  sqs receive-message \
  --queue-url http://localhost:4566/000000000000/devsecops-notifications \
  --max-number-of-messages 1 \
  --wait-time-seconds 5
```

#### 5. List Queues

```bash
aws --profile floci \
  --endpoint-url http://localhost:4566 \
  sqs list-queues
```

#### Result

The SQS queue `devsecops-notifications` was created successfully in Floci.

A test message was sent and retrieved using AWS CLI, demonstrating successful local message queue operations without requiring a real AWS account.

### 111. Create a Local DynamoDB Table and Insert Data

In this activity, a local DynamoDB table was created using Floci. Three demonstration contact records were inserted and retrieved using AWS CLI.

#### 1. Create DynamoDB Table

```bash
aws --profile floci \
  --endpoint-url http://localhost:4566 \
  dynamodb create-table \
  --table-name devsecops-contacts \
  --attribute-definitions AttributeName=id,AttributeType=S \
  --key-schema AttributeName=id,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST
```

#### 2. Verify Table Creation

```bash
aws --profile floci \
  --endpoint-url http://localhost:4566 \
  dynamodb list-tables
```

#### 3. Insert Contact Records

```bash
aws --profile floci \
  --endpoint-url http://localhost:4566 \
  dynamodb put-item \
  --table-name devsecops-contacts \
  --item '{"id":{"S":"1"},"name":{"S":"Ahmed"},"email":{"S":"ahmed@example.com"},"message":{"S":"Hello from Floci DynamoDB"}}'
```

```bash
aws --profile floci \
  --endpoint-url http://localhost:4566 \
  dynamodb put-item \
  --table-name devsecops-contacts \
  --item '{"id":{"S":"2"},"name":{"S":"Sara"},"email":{"S":"sara@example.com"},"message":{"S":"Testing local DynamoDB"}}'
```

```bash
aws --profile floci \
  --endpoint-url http://localhost:4566 \
  dynamodb put-item \
  --table-name devsecops-contacts \
  --item '{"id":{"S":"3"},"name":{"S":"Mohamed"},"email":{"S":"mohamed@example.com"},"message":{"S":"DevSecOps portfolio test"}}'
```

#### 4. Retrieve All Records

```bash
aws --profile floci \
  --endpoint-url http://localhost:4566 \
  dynamodb scan \
  --table-name devsecops-contacts
```

#### 5. Retrieve a Specific Record

```bash
aws --profile floci \
  --endpoint-url http://localhost:4566 \
  dynamodb get-item \
  --table-name devsecops-contacts \
  --key '{"id":{"S":"1"}}'
```

#### Result

The `devsecops-contacts` DynamoDB table was created locally.

Three contact records were inserted successfully and retrieved using the DynamoDB `scan` and `get-item` operations.

### 112. Create and Invoke a Local Node.js Lambda Function

In this activity, a Node.js AWS Lambda function was created, deployed and invoked locally using Floci.

#### 1. Create Lambda Function

Create the directory:

```bash
mkdir -p floci/lambda
cd floci/lambda
```

Create `index.js`:

```javascript
exports.handler = async (event) => {
    const name = event.name || "DevSecOps";

    return {
        statusCode: 200,
        body: JSON.stringify({
            message: `Hello ${name}!`,
            service: "Floci Lambda",
            status: "success"
        })
    };
};
```

#### 2. Package the Lambda Function

```bash
zip function.zip index.js
ls -lh function.zip
```

The generated ZIP archive was 352 bytes.

#### 3. Create Lambda Execution Role

```bash
aws --profile floci \
  --endpoint-url http://localhost:4566 \
  iam create-role \
  --role-name lambda-execution-role \
  --assume-role-policy-document '{
    "Version": "2012-10-17",
    "Statement": [{
      "Effect": "Allow",
      "Principal": {"Service": "lambda.amazonaws.com"},
      "Action": "sts:AssumeRole"
    }]
  }'
```

The IAM role `lambda-execution-role` was created successfully.

#### 4. Configure Floci Docker Access

Lambda execution requires Docker access. Floci was restarted with the Docker socket mounted:

```bash
docker rm -f floci

docker run -d \
  --name floci \
  -p 4566:4566 \
  -v /var/run/docker.sock:/var/run/docker.sock \
  floci/floci
```

#### 5. Deploy Lambda Function

From the repository root:

```bash
aws --profile floci \
  --endpoint-url http://localhost:4566 \
  lambda create-function \
  --function-name devsecops-hello-lambda \
  --runtime nodejs22.x \
  --role arn:aws:iam::000000000000:role/lambda-execution-role \
  --handler index.handler \
  --zip-file fileb://floci/lambda/function.zip
```

The function was created successfully with the following configuration:

| Parameter | Value |
|---|---|
| Function name | devsecops-hello-lambda |
| Runtime | nodejs22.x |
| Handler | index.handler |
| State | Active |
| Memory | 128 MB |
| Timeout | 3 seconds |
| Architecture | x86_64 |

#### 6. Invoke Lambda Function

```bash
aws --profile floci \
  --endpoint-url http://localhost:4566 \
  lambda invoke \
  --function-name devsecops-hello-lambda \
  --payload '{"name":"DevSecOps"}' \
  --cli-binary-format raw-in-base64-out \
  response.json
```

Invocation result:

```json
{
    "StatusCode": 200,
    "ExecutedVersion": "$LATEST"
}
```

#### 7. Verify Lambda Function

```bash
aws --profile floci \
  --endpoint-url http://localhost:4566 \
  lambda list-functions
```

The output confirmed that `devsecops-hello-lambda` exists and has an `Active` state.

#### Result

The Node.js Lambda function was successfully deployed and invoked locally using Floci.

The invocation returned HTTP-style status code 200, confirming successful function execution.

### 113. Storing a Demo Secret in AWS Secrets Manager (LocalStack)

**Objective:** Create, store, and verify a secret in AWS Secrets Manager using LocalStack as a local AWS environment.

#### 1. Create the Secret

Run the following command to create a demonstration secret:

```bash
aws --profile floci \
  --endpoint-url http://localhost:4566 \
  secretsmanager create-secret \
  --name devsecops/demo-secret \
  --description "Demo secret for DevSecOps portfolio" \
  --secret-string "DemoSecretValue-2026"
```

**Result:**

- Secret Name: `devsecops/demo-secret`
- Region: `us-east-1`
- Version ID: `34e7cc5a-6532-47f2-ba6f-1091dac089ea`
- Status: `AWSCURRENT`

#### 2. Verify Creation

List the available secrets in Secrets Manager:

```bash
aws --profile floci \
  --endpoint-url http://localhost:4566 \
  secretsmanager list-secrets
```

The output confirms the presence of the `devsecops/demo-secret` secret.

#### 3. Retrieve the Secret Value

Verify that the secret is stored properly:

```bash
aws --profile floci \
  --endpoint-url http://localhost:4566 \
  secretsmanager get-secret-value \
  --secret-id devsecops/demo-secret
```

**Result:**

```json
{
  "Name": "devsecops/demo-secret",
  "SecretString": "DemoSecretValue-2026",
  "VersionStages": [
    "AWSCURRENT"
  ]
}
```

#### 4. Outcome

<ins>The secret was created and retrieved successfully.</ins>

This exercise validates:

- Communication between AWS CLI and LocalStack.
- Local usage of the AWS Secrets Manager service.
- Secure storage of sensitive values.
- Secret retrieval via AWS CLI.

**Status:** Operation succeeded (Success).

**Environment:** AWS CLI + LocalStack.

**Service used:** AWS Secrets Manager.

> **Security note:** The value used above is strictly for demonstration purposes. In a real environment, avoid placing secrets directly in CLI commands, shell history, or files committed to Git.

### 114. Express API Integration with Floci (S3 & SQS)

**Objective:** Connect the Express API `POST /api/contact` endpoint to local **Floci** services to store attachments in **Amazon S3** and publish an asynchronous notification to **Amazon SQS**, while preserving message persistence in **PostgreSQL**.

#### 1. Architecture Diagram

```mermaid
flowchart LR
    Client["Client / Frontend (JSON or multipart/form-data)"]
    RateLimit["contactRateLimiter (express-rate-limit)"]
    Multer["uploadAttachment (multer <= 5 MB)"]
    Controller["contactController (Zod validation)"]
    PG[("PostgreSQL (contact_messages)")]
    S3[("Floci S3 (devsecops-portfolio-bucket)")]
    SQS[["Floci SQS (contact-notifications)"]]

    Client -->|"POST /api/contact"| RateLimit
    RateLimit --> Multer
    Multer --> Controller
    Controller -->|"1. Save via Prisma"| PG
    Controller -->|"2. Upload attachment (if present)"| S3
    Controller -->|"3. Send JSON notification"| SQS
```

#### 2. Express API Implementation

- **Floci configuration (`api/src/config/floci.js`)**: centralizes `FLOCI_ENDPOINT` (`http://localhost:4566`), `AWS_REGION` (`us-east-1`), `FLOCI_S3_BUCKET` (`devsecops-portfolio-bucket`), and `FLOCI_SQS_QUEUE_NAME` (`contact-notifications`).
- **Upload middleware (`api/src/middleware/uploadAttachment.js`)**: supports standard `application/json` requests as well as `multipart/form-data` with an optional `attachment` file (5 MB max size, allowed MIME types: PDF, TXT, CSV, JSON, JPEG, PNG, WEBP).
- **Floci service (`api/src/services/flociService.js`)**:
  - **S3 (`@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`)**: checks/creates the bucket if missing, sanitizes the filename, stores the object under `contacts/<id>/<timestamp>-<filename>`, and generates a presigned URL.
  - **SQS (`@aws-sdk/client-sqs`)**: publishes the `CONTACT_MESSAGE_CREATED` event (including attachment metadata when present) to the `contact-notifications` queue.
- **Controller & Route (`api/src/controllers/contactController.js`, `api/src/routes/contactRoutes.js`)**: runs Zod validation, Prisma insertion into PostgreSQL, and publishing to Floci S3/SQS.

#### 3. Local Communication Test

Send a contact message with an attachment:

```bash
curl -sS -X POST http://localhost:4000/api/contact \
  -F "name=Houssem Mbarki" \
  -F "email=houssem@devsecops.local" \
  -F "message=Test intégration Express -> Floci S3 + SQS" \
  -F "attachment=@/tmp/demo-attachment.txt;type=text/plain"
```

Verify the attachment in Floci S3 and the notification in Floci SQS:

```bash
aws --profile floci --endpoint-url http://localhost:4566 \
  s3 ls s3://devsecops-portfolio-bucket/contacts/ --recursive

aws --profile floci --endpoint-url http://localhost:4566 \
  sqs receive-message \
  --queue-url http://localhost:4566/000000000000/contact-notifications \
  --message-attribute-names All
```

#### 4. Result Screenshot

![Express API communication result with Floci S3 and SQS](images/59-express-floci-result.png)

**Result:**

- The message was saved in PostgreSQL (`id: "2"`).
- The attachment `demo-attachment.txt` (53 bytes) was stored in Floci S3 (`contacts/2/1796932058600-demo-attachment.txt`) with a generated `presignedUrl`.
- The `CONTACT_MESSAGE_CREATED` notification (`MessageId: 30b7046d-b558-4dcc-8ae5-7958b0349e5b`) was received in the `contact-notifications` SQS queue.

### 115. Integrating Floci into Docker Compose

**Objective:** Add the **Floci** service directly into `docker-compose.yml` so the entire stack (`postgres`, `floci`, `api`, `frontend`) runs on the `portfolio-net` network.

#### 1. Configuration Added to `docker-compose.yml`

- **`floci` service** (`floci/floci:latest`, container `portfolio-floci`):
  - Exposes port `4566:4566`.
  - Mounts the persistent volume `floci_data:/app/data` (`FLOCI_STORAGE_PERSISTENT_PATH=/app/data`) and `/var/run/docker.sock:/var/run/docker.sock` for Lambda support.
  - Uses the built-in healthcheck `/usr/local/bin/healthcheck.sh`.
- **`api` service**:
  - Points to `FLOCI_ENDPOINT=http://floci:4566` via Docker Compose internal DNS.
  - Depends on `postgres` and `floci` with `condition: service_healthy`.

#### 2. Configuration Validation

```bash
docker compose config -q && docker compose config --services
```

Declared services: `floci`, `postgres`, `api`, `frontend`.

To start the full stack with Docker Compose:

```bash
docker compose up -d --build
```

### 116. Integration Tests with Floci in GitHub Actions

**Objective:** Run Express integration tests (`PostgreSQL` + `Floci S3/SQS`) directly in GitHub Actions using a `service container`, without requiring a real AWS account.

#### 1. GitHub Actions Workflow Configuration

- **Dedicated workflow [floci-integration-tests.yml](.github/workflows/floci-integration-tests.yml)** (and `api-tests` job in [activity-6-tests.yml](.github/workflows/activity-6-tests.yml)):
  - Declares the `floci` service container (`floci/floci:latest`) on port `4566:4566` with the `/usr/local/bin/healthcheck.sh` healthcheck alongside the `postgres` service.
  - Configures test environment variables without real AWS credentials (`FLOCI_ENABLED=true`, `FLOCI_STRICT=true`, `FLOCI_ENDPOINT=http://localhost:4566`, `AWS_EC2_METADATA_DISABLED=true`).
  - Verifies Floci readiness (`curl -fsS http://localhost:4566/_floci/init`) and runs `npm test`.

#### 2. Executed Integration Tests (`api/tests/floci.integration.test.js`)

- `POST /api/contact` (`multipart/form-data` with attachment): verifies PostgreSQL persistence, actual object storage in Floci S3 (`GetObjectCommand`), and delivery of the `CONTACT_MESSAGE_CREATED` event in Floci SQS (`ReceiveMessageCommand`).
- `POST /api/contact` (JSON): verifies SQS notification delivery with `hasAttachment: false`.

**Equivalent local result (`npm run test:integration`):** `5 passed, 5 total` (`17 passed, 17 total`).

### 117. Comparison: Floci vs LocalStack vs Real AWS Cloud

**Objective:** Summarize the main differences between **Floci**, **LocalStack**, and the **real AWS Cloud** to justify choosing the right tool for each context (local development, CI/CD, or production).

#### 1. Comparison Table

| Criterion | Floci | LocalStack | Real AWS Cloud |
|---|---|---|---|
| **License & access** | Open source (**MIT**), no account or token required | Unified image requiring an account and `LOCALSTACK_AUTH_TOKEN`; free only for non-commercial use, paid commercial plans | Proprietary managed service; AWS account and IAM credentials required |
| **Services** | ~35–45+ core AWS services (S3, SQS, SNS, DynamoDB, Lambda, IAM, Secrets Manager, RDS, etc.) | Broad coverage (core services in Free Tier; advanced services and Cloud Pods in paid plans) | Full AWS catalog (200+ managed services and complete feature sets) |
| **Fidelity** | Good functional fidelity (fast in-process handlers + Docker containers for Lambda/RDS), simplified IAM/limits | Very high emulation fidelity (especially IAM and advanced integrations in paid editions) | **100% real** (networking, strict IAM, latency, quotas, VPC, and authentic SLAs) |
| **Cost** | **Free** (0 USD), no commercial restrictions | Free for non-commercial use; paid in enterprise environments (starting around 39 USD/user/month) | Pay-as-you-go billing beyond the Free Tier |
| **CI usage** | Ideal: lightweight `service container`, fast startup, zero secrets/tokens or cloud account needed | Suitable for CI, but requires managing a `LOCALSTACK_AUTH_TOKEN` and a commercial license in professional use | Costly and slower (OIDC/IAM auth, provisioning times, cleanup required); best reserved for staging/real E2E |

#### 2. Summary

- **Floci** is ideal for **local development and CI/CD pipelines** (integration tests for S3, SQS, DynamoDB, Lambda) thanks to its MIT license with no tokens or cost.
- **LocalStack** fits teams already using a **commercial license** that need specialized AWS service emulation or shared state (*Cloud Pods*).
- **Real AWS Cloud** remains essential for **staging, real IAM/network validation, load testing, and production**.

## XXIII. Introduction to Terraform

### 118. Installing and Verifying Terraform

**Objective:** Install the official **Terraform** binary (`linux_amd64`) with SHA-256 checksum verification and confirm the installed version.

#### 1. Official Binary Installation

```bash
curl -fsSL -o /tmp/terraform_1.17.3_linux_amd64.zip \
  https://releases.hashicorp.com/terraform/1.17.3/terraform_1.17.3_linux_amd64.zip
curl -fsSL -o /tmp/terraform_1.17.3_SHA256SUMS \
  https://releases.hashicorp.com/terraform/1.17.3/terraform_1.17.3_SHA256SUMS

cd /tmp && grep terraform_1.17.3_linux_amd64.zip terraform_1.17.3_SHA256SUMS | sha256sum -c -
unzip -o -j /tmp/terraform_1.17.3_linux_amd64.zip terraform -d ~/.local/bin
chmod +x ~/.local/bin/terraform
```

#### 2. Installation Verification

```bash
which terraform
terraform version
```

Result:

```text
/home/sense1/.local/bin/terraform
Terraform v1.17.3
on linux_amd64
```

#### 3. Screenshot

![Terraform installation verification](images/60-terraform-version.png)

### 119. First Terraform Project Configured for Floci

**Objective:** Create a Terraform project in the `terraform/` directory containing `providers.tf`, `main.tf`, `variables.tf`, and `outputs.tf`, and configure the `hashicorp/aws` provider to target local **Floci** endpoints (`http://localhost:4566`).

#### 1. Project Structure and Configuration

- [`terraform/providers.tf`](terraform/providers.tf): configures `hashicorp/aws` (`~> 5.0`) with `s3_use_path_style = true`, `skip_credentials_validation = true`, `skip_metadata_api_check = true`, `skip_requesting_account_id = true`, and the `endpoints` block pointing to `var.floci_endpoint` (`s3`, `sqs`, `sns`, `dynamodb`, `iam`, `lambda`, `secretsmanager`, `sts`, `logs`, `cloudwatch`).
- [`terraform/variables.tf`](terraform/variables.tf): defines `aws_region`, `floci_endpoint`, `aws_access_key`, `aws_secret_key`, `project_name`, `environment`, `s3_bucket_name`, `sqs_queue_name`, and `dynamodb_table_name`.
- [`terraform/main.tf`](terraform/main.tf): declares an S3 bucket (`aws_s3_bucket.attachments`), an SQS queue (`aws_sqs_queue.notifications`), and a DynamoDB table (`aws_dynamodb_table.contacts`).
- [`terraform/outputs.tf`](terraform/outputs.tf): exposes `floci_endpoint`, `s3_bucket_name`, `s3_bucket_arn`, `sqs_queue_url`, `sqs_queue_arn`, `dynamodb_table_name`, and `dynamodb_table_arn`.

### 120. Terraform Initialization, Formatting, Validation, and Planning

**Objective:** Initialize the Terraform project, format HCL files, validate syntax, and preview the execution plan against Floci.

#### 1. Executed Commands

```bash
cd terraform
terraform init
terraform fmt
terraform validate
terraform plan
```

#### 2. Result Screenshot

![Running terraform init, fmt, validate, and plan](images/61-terraform-plan.png)

**Result:**

- `terraform init`: `hashicorp/aws v5.100.0` provider initialized.
- `terraform fmt`: `.tf` file formatting verified.
- `terraform validate`: `Success! The configuration is valid.`
- `terraform plan`: `Plan: 3 to add, 0 to change, 0 to destroy.` (`aws_s3_bucket.attachments`, `aws_sqs_queue.notifications`, `aws_dynamodb_table.contacts`).

### 121. Automatically Creating Resources in Floci with Terraform (S3, SQS, DynamoDB)

**Objective:** Automatically provision an **S3** bucket, an **SQS** queue, and a **DynamoDB** table in **Floci** using `terraform apply`, then verify their creation via AWS CLI.

#### 1. Terraform File (`terraform/main.tf`)

```hcl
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
```

#### 2. Applying and Verifying Resources

```bash
cd terraform
terraform apply -auto-approve

aws --profile floci --endpoint-url http://localhost:4566 s3 ls
aws --profile floci --endpoint-url http://localhost:4566 sqs list-queues
aws --profile floci --endpoint-url http://localhost:4566 dynamodb list-tables
```

#### 3. Result Screenshot (`terraform apply`)

![terraform apply result and S3, SQS, DynamoDB verification in Floci](images/62-terraform-apply.png)

**Result:**

- `Apply complete! Resources: 3 added, 0 changed, 0 destroyed.`
- **S3**: `devsecops-portfolio-tf-bucket` (`arn:aws:s3:::devsecops-portfolio-tf-bucket`)
- **SQS**: `http://localhost:4566/000000000000/contact-notifications-tf` (`arn:aws:sqs:us-east-1:000000000000:contact-notifications-tf`)
- **DynamoDB**: `devsecops-contacts-tf` (`arn:aws:dynamodb:us-east-1:000000000000:table/devsecops-contacts-tf`)

### 122. Verifying Created Resources via AWS CLI

**Objective:** Confirm using AWS CLI that the **S3** bucket, **SQS** queue, and **DynamoDB** table created by Terraform exist in **Floci**.

#### 1. Executed Commands

```bash
aws --profile floci --endpoint-url http://localhost:4566 s3 ls
aws --profile floci --endpoint-url http://localhost:4566 sqs list-queues
aws --profile floci --endpoint-url http://localhost:4566 dynamodb list-tables
aws --profile floci --endpoint-url http://localhost:4566 dynamodb describe-table \
  --table-name devsecops-contacts-tf \
  --query 'Table.{TableName:TableName,TableStatus:TableStatus,KeySchema:KeySchema}'
```

#### 2. Result Screenshot

![AWS CLI verification of Terraform resources in Floci](images/63-aws-cli-verify.png)

**Result:**

- **S3**: `devsecops-portfolio-tf-bucket` listed in `s3 ls`.
- **SQS**: `http://localhost:4566/000000000000/contact-notifications-tf` listed in `sqs list-queues`.
- **DynamoDB**: `devsecops-contacts-tf` table in `ACTIVE` status with `id` (`HASH`) key schema.

### 123. Destroying Resources with `terraform destroy`

**Objective:** Cleanly remove all Terraform-managed resources in **Floci** and verify their deletion.

#### 1. Executed Commands

```bash
cd terraform
terraform destroy -auto-approve

aws --profile floci --endpoint-url http://localhost:4566 s3 ls
aws --profile floci --endpoint-url http://localhost:4566 sqs list-queues
aws --profile floci --endpoint-url http://localhost:4566 dynamodb list-tables
```

#### 2. Result Screenshot

![terraform destroy result and post-deletion verification](images/64-terraform-destroy.png)

**Result:**

- `Destroy complete! Resources: 3 destroyed.` (`aws_s3_bucket.attachments`, `aws_dynamodb_table.contacts`, `aws_sqs_queue.notifications`).
- AWS CLI verification confirms that `devsecops-portfolio-tf-bucket`, `contact-notifications-tf`, and `devsecops-contacts-tf` are no longer present in Floci.

## XXIV. Advanced Terraform

### 124. Refactoring Terraform Configuration into Reusable Modules

**Objective:** Refactor the flat Terraform configuration into composable, reusable modules so infrastructure components (`S3`, `SQS`, `DynamoDB`) can be shared across environments without duplicating resource definitions.

#### 1. Modular Directory Architecture

```text
terraform/
├── main.tf
├── outputs.tf
├── providers.tf
├── variables.tf
├── modules/
│   ├── storage/              # Reusable S3 bucket module
│   │   ├── main.tf
│   │   ├── variables.tf
│   │   └── outputs.tf
│   ├── notifications/        # Reusable SQS queue module
│   │   ├── main.tf
│   │   ├── variables.tf
│   │   └── outputs.tf
│   ├── database/             # Reusable DynamoDB table module
│   │   ├── main.tf
│   │   ├── variables.tf
│   │   └── outputs.tf
│   └── portfolio_stack/      # Composition module combining all 3 services + common tags
│       ├── main.tf
│       ├── variables.tf
│       └── outputs.tf
└── environments/
    ├── dev/
    ├── staging/
    └── prod/
```

#### 2. Module Responsibilities

| Module | Resources Managed | Key Inputs | Key Outputs |
| :--- | :--- | :--- | :--- |
| `modules/storage` | `aws_s3_bucket.this` | `bucket_name`, `force_destroy`, `tags` | `bucket_name`, `bucket_arn` |
| `modules/notifications` | `aws_sqs_queue.this` | `queue_name`, `message_retention_seconds`, `visibility_timeout_seconds`, `tags` | `queue_url`, `queue_arn` |
| `modules/database` | `aws_dynamodb_table.this` | `table_name`, `billing_mode`, `hash_key`, `point_in_time_recovery_enabled`, `deletion_protection_enabled`, `tags` | `table_name`, `table_arn` |
| `modules/portfolio_stack` | Composes `storage`, `notifications`, and `database` | `project_name`, `environment`, plus module-specific overrides | `s3_bucket_*`, `sqs_queue_*`, `dynamodb_table_*` |

#### 3. Root Composition (`terraform/main.tf`)

```hcl
module "portfolio_stack" {
  source = "./modules/portfolio_stack"

  project_name = var.project_name
  environment  = var.environment

  s3_bucket_name   = var.s3_bucket_name
  s3_force_destroy = var.s3_force_destroy

  sqs_queue_name                 = var.sqs_queue_name
  sqs_message_retention_seconds  = var.sqs_message_retention_seconds
  sqs_visibility_timeout_seconds = var.sqs_visibility_timeout_seconds

  dynamodb_table_name                    = var.dynamodb_table_name
  dynamodb_billing_mode                  = var.dynamodb_billing_mode
  dynamodb_point_in_time_recovery_enabled = var.dynamodb_point_in_time_recovery_enabled
  dynamodb_deletion_protection_enabled    = var.dynamodb_deletion_protection_enabled
}
```

### 125. Separate Environment Configurations (`dev`, `staging`, `prod`)

**Objective:** Isolate state, naming, and operational safeguards per environment (`dev`, `staging`, `prod`) while reusing `modules/portfolio_stack` and targeting Floci locally.

#### 1. Environment Differences

| Setting | `dev` (`environments/dev`) | `staging` (`environments/staging`) | `prod` (`environments/prod`) |
| :--- | :--- | :--- | :--- |
| **Environment Tag** | `dev` | `staging` | `prod` |
| **S3 Bucket Name** | `devsecops-portfolio-dev-attachments` | `devsecops-portfolio-staging-attachments` | `devsecops-portfolio-prod-attachments` |
| **S3 `force_destroy`** | `true` | `true` | `false` |
| **SQS Queue Name** | `devsecops-portfolio-dev-notifications` | `devsecops-portfolio-staging-notifications` | `devsecops-portfolio-prod-notifications` |
| **SQS Retention** | `86400` (1 day) | `345600` (4 days) | `1209600` (14 days) |
| **SQS Visibility Timeout** | `30` seconds | `60` seconds | `120` seconds |
| **DynamoDB Table Name** | `devsecops-portfolio-dev-contacts` | `devsecops-portfolio-staging-contacts` | `devsecops-portfolio-prod-contacts` |
| **DynamoDB PITR** | `false` | `true` | `true` |
| **DynamoDB Deletion Protection** | `false` | `false` | `true` |

#### 2. Validation and Execution Commands

```bash
# Format check across all modules and environments
terraform -chdir=terraform fmt -recursive -check

# Validate & plan each isolated environment
for env in dev staging prod; do
  terraform -chdir="terraform/environments/${env}" init
  terraform -chdir="terraform/environments/${env}" validate
  terraform -chdir="terraform/environments/${env}" plan
done

# Example live deployment & cleanup in dev against Floci
terraform -chdir=terraform/environments/dev apply -auto-approve
aws --profile floci --endpoint-url http://localhost:4566 s3 ls
terraform -chdir=terraform/environments/dev destroy -auto-approve
```

**Result:**

- `terraform fmt -recursive -check`: Passed with zero formatting issues across `terraform/` and all submodules/environments.
- `terraform validate`: `Success! The configuration is valid.` for root `terraform/`, `environments/dev`, `environments/staging`, and `environments/prod`.
- `terraform plan`: `Plan: 3 to add, 0 to change, 0 to destroy.` for all three environments with isolated resource names, tags, retention policies, and protection flags.
- `terraform apply` + `terraform destroy` (`dev` verification against Floci): Provisioned `devsecops-portfolio-dev-attachments`, `devsecops-portfolio-dev-notifications`, and `devsecops-portfolio-dev-contacts` (`Apply complete! Resources: 3 added, 0 changed, 0 destroyed.`), verified in Floci via AWS CLI, and destroyed cleanly (`Destroy complete! Resources: 3 destroyed.`).

### 126. Role of the Terraform State File (`terraform.tfstate`)

The **Terraform State** (`terraform.tfstate`) is the source-of-truth snapshot that maps your HCL resource declarations (e.g., `module.portfolio_stack.module.storage.aws_s3_bucket.this`) to real-world infrastructure resources and their IDs/ARNs in AWS or Floci.

- **Resource mapping & dependency tracking:** Records resource IDs, ARNs, and attribute dependencies so Terraform knows the exact creation and destruction order.
- **Drift & change detection:** Compares the desired `.tf` configuration against the last known state (and refreshes live attributes) to compute minimal `plan` diffs (`create`, `update`, `destroy`).
- **Team collaboration & security:** Because state files can contain sensitive values (e.g., keys, endpoints, secrets) and must not be edited concurrently, they should never be committed to Git (`*.tfstate*` is gitignored) and should instead be stored in a **remote backend** with state locking.

### 127. Configuring an S3 Remote Backend in Floci

**Objective:** Store each environment's Terraform state remotely in an **S3** bucket hosted in **Floci** (`devsecops-terraform-state`) with S3 native state locking (`use_lockfile = true`, creating `.tflock` objects during active runs).

#### 1. Bootstrap the Floci State Bucket

```bash
# Ensure the S3 state bucket exists with versioning enabled
aws --profile floci --endpoint-url http://localhost:4566 s3 mb s3://devsecops-terraform-state
aws --profile floci --endpoint-url http://localhost:4566 s3api put-bucket-versioning \
  --bucket devsecops-terraform-state \
  --versioning-configuration Status=Enabled
```

#### 2. S3 Backend Configuration (`providers.tf`)

Each Terraform root configuration uses a distinct state key inside `s3://devsecops-terraform-state`:

- `terraform/providers.tf` -> `key = "root/terraform.tfstate"`
- `terraform/environments/dev/providers.tf` -> `key = "environments/dev/terraform.tfstate"`
- `terraform/environments/staging/providers.tf` -> `key = "environments/staging/terraform.tfstate"`
- `terraform/environments/prod/providers.tf` -> `key = "environments/prod/terraform.tfstate"`

Example from `terraform/environments/dev/providers.tf`:

```hcl
terraform {
  required_version = ">= 1.10.0"

  backend "s3" {
    bucket                      = "devsecops-terraform-state"
    key                         = "environments/dev/terraform.tfstate"
    region                      = "us-east-1"
    access_key                  = "test"
    secret_key                  = "test"
    use_path_style              = true
    use_lockfile                = true
    skip_credentials_validation = true
    skip_metadata_api_check     = true
    skip_requesting_account_id  = true
    skip_region_validation      = true
    skip_s3_checksum            = true

    endpoints = {
      s3 = "http://localhost:4566"
    }
  }

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}
```

#### 3. Verification Output

```bash
terraform -chdir=terraform/environments/dev init -migrate-state -force-copy
terraform -chdir=terraform/environments/dev apply -auto-approve

aws --profile floci --endpoint-url http://localhost:4566 s3 ls s3://devsecops-terraform-state --recursive
terraform -chdir=terraform/environments/dev state list
terraform -chdir=terraform/environments/dev plan
```

**Result:**

- `Successfully configured the backend "s3"!` across root, `dev`, `staging`, and `prod` configurations.
- Remote state object verified in Floci: `environments/dev/terraform.tfstate` (`8365` bytes) inside `s3://devsecops-terraform-state`.
- `terraform -chdir=terraform/environments/dev state list` returns all 3 module-managed resources from remote S3 state, and `terraform plan` confirms `No changes. Your infrastructure matches the configuration.`

### 128. Enabling State Locking and Verifying Concurrent Run Blocking

**Objective:** Enable remote state locking (`use_lockfile = true` in the `s3` backend) and verify that a second simultaneous Terraform run against the same environment is blocked while the lock is held.

#### 1. Concurrent Execution Test

```bash
cd terraform/environments/staging

# Start a long-running apply in the background (acquires the S3 .tflock file)
terraform apply -auto-approve &

# Verify the lock file exists in Floci S3 while apply is in progress
aws --profile floci --endpoint-url http://localhost:4566 \
  s3 ls s3://devsecops-terraform-state/environments/staging/

# Launch a second concurrent execution (blocked by the state lock)
terraform plan
```

#### 2. Result Screenshot

![Terraform state lock blocking a second concurrent execution](images/65-terraform-state-lock.png)

**Result:**

- While the first `terraform apply` holds the lock (`environments/staging/terraform.tfstate.tflock`, `253` bytes in `s3://devsecops-terraform-state`), the second `terraform plan` exits immediately (`exit code 1`) with `Error: Error acquiring the state lock` (`412 PreconditionFailed`).
- The lock metadata identifies the holder (`Operation: OperationTypeApply`, `Who: sense1@SenSe1-Laptop`, `ID: d4c6784e-262a-d8f4-870a-6a43a2ba255d`, `Version: 1.17.3`).
- Once the first execution completes (and after cleanup with `terraform destroy -auto-approve`), the `.tflock` file is automatically released from Floci S3.

### 129. Adding Trivy IaC Scan to the CI Pipeline

**Objective:** Add automated **Trivy IaC** (`config` scan) analysis for all Terraform modules and environments to `.github/workflows/activity-6-tests.yml`, while running `docker-build` on GitHub-hosted `ubuntu-24.04` runners and publishing signed images to **GHCR** and **Docker Hub**.

#### 1. CI Pipeline Stage (`iac-scan`)

```yaml
  iac-scan:
    name: "IaC Security Scan (Trivy)"
    needs: sast
    runs-on: ubuntu-24.04
    timeout-minutes: 10

    steps:
      - name: Checkout repository
        uses: actions/checkout@08c6903cd8c0fde910a37f88322edcfb5dd907a8 # v5.0.0

      - name: Run Trivy IaC scan on Terraform
        uses: aquasecurity/trivy-action@ed142fd0673e97e23eac54620cfb913e5ce36c25 # v0.36.0
        with:
          scan-type: config
          scan-ref: terraform
          format: table
          severity: HIGH,CRITICAL
          exit-code: '1'
```

#### 2. Terraform Security Hardening & Local Verification

- Added `aws_s3_bucket_public_access_block` (`block_public_acls`, `block_public_policy`, `ignore_public_acls`, `restrict_public_buckets`) and `aws_s3_bucket_server_side_encryption_configuration` (`AES256`, with `#trivy:ignore:AWS-0132` documented for local Floci SSE-S3 usage) in `terraform/modules/storage/main.tf`.
- Enabled `sqs_managed_sse_enabled = true` on `aws_sqs_queue.this` in `terraform/modules/notifications/main.tf`.
- Added a dedicated `aws_kms_key.this` (`enable_key_rotation = true`) and `server_side_encryption` (`kms_key_arn`) on `aws_dynamodb_table.this` in `terraform/modules/database/main.tf` (with `kms` endpoint routed to Floci).
- Verified locally with `aquasec/trivy:0.69.3`:

```bash
docker run --rm -v "$(pwd):/workspace" aquasec/trivy:0.69.3 config \
  --severity HIGH,CRITICAL --format table --exit-code 1 /workspace/terraform
```

**Result:**

- Trivy IaC scan passes with **0** `HIGH` / `CRITICAL` misconfigurations across root `terraform/`, `environments/{dev,staging,prod}`, `modules/database`, `modules/notifications`, and `modules/storage`.
- `docker-build` in `.github/workflows/activity-6-tests.yml` now depends on `iac-scan`, runs on GitHub-hosted `ubuntu-24.04`, and pushes, signs (Cosign), and verifies multi-architecture images on **GHCR** and **Docker Hub** (`DOCKERHUB_USERNAME` / `DOCKERHUB_TOKEN`).

### 130. Deliberate Terraform Misconfiguration Test (`iac-scan` Blocking Verification)

**Objective:** Intentionally introduce insecure Terraform settings (allowing public S3 bucket access and disabling SQS encryption) to verify that the **Trivy IaC** security gate blocks the CI pipeline before `docker-build`.

#### 1. Temporary Misconfigurations Tested

```hcl
# In terraform/modules/storage/main.tf
resource "aws_s3_bucket_public_access_block" "this" {
  bucket = aws_s3_bucket.this.id

  block_public_acls       = false
  block_public_policy     = false
  ignore_public_acls      = false
  restrict_public_buckets = false
}

# In terraform/modules/notifications/main.tf
resource "aws_sqs_queue" "this" {
  name                       = var.queue_name
  message_retention_seconds  = var.message_retention_seconds
  visibility_timeout_seconds = var.visibility_timeout_seconds
  sqs_managed_sse_enabled    = false
  tags                       = var.tags
}
```

#### 2. Pipeline Scanner Execution & Failure Screenshot

```bash
docker run --rm -v "$(pwd):/workspace" aquasec/trivy:0.69.3 config \
  --skip-version-check --severity HIGH,CRITICAL --format table --exit-code 1 /workspace/terraform
```

![Trivy IaC pipeline scan blocking deliberate Terraform misconfigurations](images/66-trivy-iac-failure.png)

**Result:**

- **Trivy IaC** failed immediately (`exit code 1`) with **20** `HIGH` misconfigurations across the 4 stacks:
  - `AWS-0096` (`HIGH`): Queue is not encrypted (`modules/notifications/main.tf`, `4` findings).
  - `AWS-0086`, `AWS-0087`, `AWS-0091`, `AWS-0093` (`HIGH`): S3 Public Access Block disabled (`modules/storage/main.tf`, `16` findings).
- In `.github/workflows/activity-6-tests.yml`, this causes the `iac-scan` job (`exit-code: '1'`) to fail and blocks the downstream `docker-build` stage.
- After capturing the evidence, both modules were restored to `true` and re-verified (`0` misconfigurations, `exit code 0`).

### 131. Testing OpenTofu and Comparing with Terraform

**Objective:** Run **OpenTofu** (`tofu`) against the exact same modular HCL infrastructure and Floci S3 remote state to verify compatibility and compare both tools.

#### 1. Executed Commands (`environments/dev`)

```bash
tofu version
# OpenTofu v1.13.11 on linux_amd64

TF_DATA_DIR=/tmp/tofu-dev-data tofu -chdir=terraform/environments/dev init
TF_DATA_DIR=/tmp/tofu-dev-data tofu -chdir=terraform/environments/dev validate
TF_DATA_DIR=/tmp/tofu-dev-data tofu -chdir=terraform/environments/dev plan
```

#### 2. Observed Result

- `tofu init`: Successfully initialized the same S3 remote backend (`devsecops-terraform-state`, key `environments/dev/terraform.tfstate`), all 4 local modules (`portfolio_stack`, `storage`, `notifications`, `database`), and `hashicorp/aws v5.100.0` from `registry.opentofu.org`.
- `tofu validate`: `Success! The configuration is valid.`
- `tofu plan`: Refreshed all 6 live Floci resources (`aws_kms_key`, `aws_sqs_queue`, `aws_s3_bucket`, `aws_s3_bucket_public_access_block`, `aws_s3_bucket_server_side_encryption_configuration`, `aws_dynamodb_table`) from the Terraform-created remote state with `No changes. Your infrastructure matches the configuration.`

#### 3. Terraform vs OpenTofu Comparison

| Aspect | Terraform (`v1.17.3`) | OpenTofu (`v1.13.11`) |
| :--- | :--- | :--- |
| **License** | BSL 1.1 (Business Source License, source-available) | MPL 2.0 (true OSI open-source, Linux Foundation / CNCF) |
| **Provider Registry** | `registry.terraform.io` | `registry.opentofu.org` (auto-rewrites `.terraform.lock.hcl` hashes on `tofu init`) |
| **HCL & State Compatibility** | Native `.tf` & `.tfstate` | Drop-in compatible with existing `.tf` modules, S3 backend (`use_lockfile`), and `.tfstate` |
| **Exclusive / Notable Features** | HCP Terraform native integration, HashiCorp-maintained ecosystem | Native client-side state & plan encryption, `early` variable evaluation in backends/modules |
| **Community & Governance** | HashiCorp / IBM | Community-driven under the Linux Foundation |
| **CI/CD & Floci Integration** | Identical CLI flags (`fmt`, `validate`, `plan`, `apply`, `destroy`) | Identical CLI workflow (`tofu fmt`, `validate`, `plan`, `apply`, `destroy`) against Floci |

### 133. Discovering Pulumi with Floci and Comparing Terraform, OpenTofu, and Pulumi

**Objective:** Provision an **S3** bucket (`devsecops-portfolio-pulumi-bucket`) with Public Access Block in **Floci** using **Pulumi** (`v3.280.0`) and **TypeScript**, then compare Terraform, OpenTofu, and Pulumi.

#### 1. Executed Commands (`pulumi/`)

```bash
cd pulumi
npm install
PULUMI_BACKEND_URL="file://$(pwd)/.pulumi-state" PULUMI_CONFIG_PASSPHRASE="" pulumi stack select dev --create
PULUMI_BACKEND_URL="file://$(pwd)/.pulumi-state" PULUMI_CONFIG_PASSPHRASE="" pulumi up --yes

aws --profile floci --endpoint-url http://localhost:4566 s3 ls

# Cleanup
PULUMI_BACKEND_URL="file://$(pwd)/.pulumi-state" PULUMI_CONFIG_PASSPHRASE="" pulumi destroy --yes
```

**Result:**

- `pulumi up --yes`: Provisioned `+ 4 created` resources (`pulumi:pulumi:Stack`, `pulumi:providers:aws`, `aws:s3:BucketV2`, `aws:s3:BucketPublicAccessBlock`) in Floci in `2s`, exporting `s3BucketName = "devsecops-portfolio-pulumi-bucket"` and `s3BucketArn = "arn:aws:s3:::devsecops-portfolio-pulumi-bucket"`.
- Verified via AWS CLI: `devsecops-portfolio-pulumi-bucket` appeared in `aws --profile floci --endpoint-url http://localhost:4566 s3 ls`, and was cleanly removed with `pulumi destroy --yes` (`- 4 deleted`).

#### 2. Terraform vs OpenTofu vs Pulumi Comparison

- **Terraform** uses declarative **HCL** (`.tf`) with HashiCorp's **BSL 1.1** license and the `registry.terraform.io` provider ecosystem; it excels at standardized, team-wide declarative infrastructure.
- **OpenTofu** is a **drop-in open-source fork (MPL 2.0)** maintained by the Linux Foundation that uses the exact same HCL syntax and state model, plus community features such as client-side state/plan encryption and early variable evaluation.
- **Pulumi** uses general-purpose programming languages (**TypeScript**, **Python**, **Go**, etc.) under **Apache 2.0**, enabling real loops, conditionals, type-checking, unit tests, and code reuse alongside existing application stacks while managing state declaratively.

## XXV. Terraform + Ansible Automation

### 134. End-to-End Infrastructure Provisioning and Server Configuration (`Terraform -> Ansible -> Docker / K3s`)

**Objective:** Automate infrastructure creation with **Terraform** (network, target Ubuntu server, Floci cloud resources, and dynamic Ansible inventory) and immediately configure the provisioned server and deploy container/K3s workloads with **Ansible**.

#### 1. Automation Workflow Diagram

```mermaid
flowchart LR
    TF["Terraform (terraform/automation)"] --> NET["Docker Network + Ubuntu Node (devsecops-app-node)"]
    TF --> FLOCI["Floci Cloud Resources (S3, SQS, DynamoDB + KMS)"]
    TF --> INV["Dynamic Ansible Inventory + Vars (inventory.terraform.ini)"]
    INV --> ANS["Ansible Playbook (terraform-k3s-docker.yml)"]
    NET --> ANS
    ANS --> CFG["Server Baseline (Python3, curl, jq, /etc/devsecops/infra.env)"]
    ANS --> K3S["K3s Manifest (/opt/devsecops/k3s-portfolio.yaml)"]
    ANS --> WEB["Docker Workload (devsecops-auto-web NGINX :18080 HTTP 200)"]
```

#### 2. Key Files

- [`terraform/automation/main.tf`](terraform/automation/main.tf): Provisions `docker_network.infra` (`devsecops-automation-net`), `docker_container.app_server` (`devsecops-app-node`, `ubuntu:24.04`), Floci resources via `../modules/portfolio_stack`, and renders [`ansible/inventory.terraform.ini`](ansible/inventory.terraform.ini) + `ansible/group_vars/terraform_vars.yml` using `local_file`.
- [`ansible/playbooks/terraform-k3s-docker.yml`](ansible/playbooks/terraform-k3s-docker.yml):
  1. Connects to `devsecops-app-node`, bootstraps `python3`, installs `ca-certificates`, `curl`, and `jq`, writes `/etc/devsecops/infra.env` with Terraform outputs, and deploys the Kubernetes/K3s manifest `/opt/devsecops/k3s-portfolio.yaml`.
  2. Deploys the `devsecops-auto-web` (`nginx:1.27-alpine`) Docker container connected to Terraform's `devsecops-automation-net` (`18080:80`) and verifies an HTTP `200` response.

#### 3. Executed Commands & Result Screenshot

```bash
terraform -chdir=terraform/automation init
terraform -chdir=terraform/automation apply -auto-approve
ansible-playbook -i ansible/inventory.terraform.ini ansible/playbooks/terraform-k3s-docker.yml
```

![Terraform infrastructure provisioning followed by Ansible server and Docker/K3s configuration](images/67-terraform-ansible-automation.png)

**Result:**

- **Terraform (`terraform/automation`)**: Created all infrastructure resources (`11` total across Docker network/node, Floci S3/SQS/DynamoDB+KMS, and generated Ansible inventory/vars) and stored remote state in `s3://devsecops-terraform-state/automation/terraform.tfstate`.
- **Ansible (`PLAY RECAP`)**: `devsecops-app-node` (`ok=8 changed=4 failed=0`) and `localhost` (`ok=3 changed=1 failed=0`) completed cleanly, confirming `jq-1.7`, `/etc/devsecops/infra.env`, `/opt/devsecops/k3s-portfolio.yaml`, and live HTTP `200` on `http://127.0.0.1:18080`.

### 135. Full Infrastructure Destruction and Automated Rebuild

**Objective:** Tear down the entire provisioned infrastructure and rebuild it from scratch using only the repository's automation scripts, measuring the full recovery time.

#### 1. Automation Scripts

- [`scripts/destroy-infra.sh`](scripts/destroy-infra.sh): Removes the Ansible-managed workload container (`devsecops-auto-web`) and destroys all Terraform-managed resources (`terraform -chdir=terraform/automation destroy -auto-approve`).
- [`scripts/rebuild-infra.sh`](scripts/rebuild-infra.sh): Verifies the Floci remote state bucket, initializes Terraform, provisions all infrastructure resources, executes the Ansible playbook, and verifies HTTP `200` on `http://127.0.0.1:18080`.

#### 2. Executed Commands

```bash
chmod +x scripts/destroy-infra.sh scripts/rebuild-infra.sh

# 1. Destroy the entire infrastructure
./scripts/destroy-infra.sh

# 2. Rebuild everything solely with the automation script
./scripts/rebuild-infra.sh
```

#### 3. Measured Timings & Result

| Phase | Script | Outcome | Duration |
| :--- | :--- | :--- | :--- |
| **Full Teardown** | `./scripts/destroy-infra.sh` | Removed `devsecops-auto-web` + `Destroy complete! Resources: 11 destroyed.` | **12s** |
| **Full Rebuild** | `./scripts/rebuild-infra.sh` | `11` Terraform resources created + Ansible configured (`ok=8` / `ok=3`) + HTTP `200` on `:18080` | **69s** (`1m 9s`) |
