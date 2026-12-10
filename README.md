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

### 113. Stockage d'un secret de démonstration dans AWS Secrets Manager (LocalStack)

**Objectif :** Créer, stocker et vérifier un secret dans AWS Secrets Manager en utilisant LocalStack comme environnement AWS local.

#### 1. Création du secret

Exécuter la commande suivante pour créer un secret de démonstration :

```bash
aws --profile floci \
  --endpoint-url http://localhost:4566 \
  secretsmanager create-secret \
  --name devsecops/demo-secret \
  --description "Demo secret for DevSecOps portfolio" \
  --secret-string "DemoSecretValue-2026"
```

**Résultat :**

- Secret Name : `devsecops/demo-secret`
- Région : `us-east-1`
- Version ID : `34e7cc5a-6532-47f2-ba6f-1091dac089ea`
- Status : `AWSCURRENT`

#### 2. Vérification de la création

Lister les secrets disponibles dans Secrets Manager :

```bash
aws --profile floci \
  --endpoint-url http://localhost:4566 \
  secretsmanager list-secrets
```

Le résultat confirme la présence du secret `devsecops/demo-secret`.

#### 3. Récupération de la valeur du secret

Vérifier que le secret est correctement enregistré :

```bash
aws --profile floci \
  --endpoint-url http://localhost:4566 \
  secretsmanager get-secret-value \
  --secret-id devsecops/demo-secret
```

**Résultat :**

```json
{
  "Name": "devsecops/demo-secret",
  "SecretString": "DemoSecretValue-2026",
  "VersionStages": [
    "AWSCURRENT"
  ]
}
```

#### 4. Résultat obtenu

<ins>La création et la récupération du secret ont été réalisées avec succès.</ins>

Cette manipulation permet de valider :

- La communication entre AWS CLI et LocalStack.
- L'utilisation du service AWS Secrets Manager en local.
- Le stockage sécurisé de valeurs sensibles.
- La récupération des secrets via AWS CLI.

**Statut :** Opération réussie (Success).

**Environnement :** AWS CLI + LocalStack.

**Service utilisé :** AWS Secrets Manager.

> **Note de sécurité :** La valeur utilisée est uniquement destinée à la démonstration. Dans un environnement réel, il faut éviter de placer des secrets directement dans les commandes, l'historique du terminal ou les fichiers versionnés dans Git.