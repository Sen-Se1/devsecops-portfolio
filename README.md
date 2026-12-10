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

### 114. Communication entre l'API Express et Floci (S3 & SQS)

**Objectif :** Connecter l'endpoint `POST /api/contact` de l'API Express aux services locaux **Floci** afin de stocker les pièces jointes dans **Amazon S3** et d'envoyer une notification asynchrone dans **Amazon SQS**, tout en conservant la persistance des messages dans **PostgreSQL**.

#### 1. Schéma d'architecture

```mermaid
flowchart LR
    Client["Client / Frontend (JSON ou multipart/form-data)"]
    RateLimit["contactRateLimiter (express-rate-limit)"]
    Multer["uploadAttachment (multer <= 5 Mo)"]
    Controller["contactController (Validation Zod)"]
    PG[("PostgreSQL (contact_messages)")]
    S3[("Floci S3 (devsecops-portfolio-bucket)")]
    SQS[["Floci SQS (contact-notifications)"]]

    Client -->|"POST /api/contact"| RateLimit
    RateLimit --> Multer
    Multer --> Controller
    Controller -->|"1. Sauvegarde Prisma"| PG
    Controller -->|"2. Upload pièce jointe (si présente)"| S3
    Controller -->|"3. Envoi notification JSON"| SQS
```

#### 2. Implémentation dans l'API Express

- **Configuration Floci (`api/src/config/floci.js`)** : centralise `FLOCI_ENDPOINT` (`http://localhost:4566`), `AWS_REGION` (`us-east-1`), `FLOCI_S3_BUCKET` (`devsecops-portfolio-bucket`) et `FLOCI_SQS_QUEUE_NAME` (`contact-notifications`).
- **Middleware d'upload (`api/src/middleware/uploadAttachment.js`)** : accepte les requêtes `application/json` classiques ainsi que `multipart/form-data` avec un fichier optionnel `attachment` (taille max 5 Mo, types MIME autorisés : PDF, TXT, CSV, JSON, JPEG, PNG, WEBP).
- **Service Floci (`api/src/services/flociService.js`)** :
  - **S3 (`@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`)** : vérifie/crée le bucket si absent, nettoie le nom du fichier, dépose l'objet sous `contacts/<id>/<timestamp>-<filename>` et génère une URL pré-signée.
  - **SQS (`@aws-sdk/client-sqs`)** : publie l'événement `CONTACT_MESSAGE_CREATED` (avec les métadonnées de la pièce jointe le cas échéant) dans la file `contact-notifications`.
- **Contrôleur & Route (`api/src/controllers/contactController.js`, `api/src/routes/contactRoutes.js`)** : enchaîne validation Zod, insertion Prisma dans PostgreSQL puis publication vers Floci S3/SQS.

#### 3. Test de communication en local

Envoyer un message de contact avec une pièce jointe :

```bash
curl -sS -X POST http://localhost:4000/api/contact \
  -F "name=Houssem Mbarki" \
  -F "email=houssem@devsecops.local" \
  -F "message=Test intégration Express -> Floci S3 + SQS" \
  -F "attachment=@/tmp/demo-attachment.txt;type=text/plain"
```

Vérifier la pièce jointe dans Floci S3 et la notification dans Floci SQS :

```bash
aws --profile floci --endpoint-url http://localhost:4566 \
  s3 ls s3://devsecops-portfolio-bucket/contacts/ --recursive

aws --profile floci --endpoint-url http://localhost:4566 \
  sqs receive-message \
  --queue-url http://localhost:4566/000000000000/contact-notifications \
  --message-attribute-names All
```

#### 4. Capture du résultat

![Résultat de la communication Express API avec Floci S3 et SQS](images/59-express-floci-result.png)

**Résultat :**

- Le message a été enregistré dans PostgreSQL (`id: "2"`).
- La pièce jointe `demo-attachment.txt` (53 octets) a été stockée dans Floci S3 (`contacts/2/1796932058600-demo-attachment.txt`) avec génération d'une `presignedUrl`.
- La notification `CONTACT_MESSAGE_CREATED` (`MessageId: 30b7046d-b558-4dcc-8ae5-7958b0349e5b`) a été reçue dans la file SQS `contact-notifications`.

### 115. Intégration de Floci dans Docker Compose

**Objectif :** Ajouter le service **Floci** directement dans `docker-compose.yml` afin de lancer l'ensemble de la stack (`postgres`, `floci`, `api`, `frontend`) sur le réseau `portfolio-net`.

#### 1. Configuration ajoutée dans `docker-compose.yml`

- **Service `floci`** (`floci/floci:latest`, conteneur `portfolio-floci`) :
  - Expose le port `4566:4566`.
  - Monte le volume persistant `floci_data:/app/data` (`FLOCI_STORAGE_PERSISTENT_PATH=/app/data`) et `/var/run/docker.sock:/var/run/docker.sock` pour le support Lambda.
  - Utilise le healthcheck intégré `/usr/local/bin/healthcheck.sh`.
- **Service `api`** :
  - Pointe désormais vers `FLOCI_ENDPOINT=http://floci:4566` via le DNS interne Docker Compose.
  - Dépend de `postgres` et `floci` avec `condition: service_healthy`.

#### 2. Validation de la configuration

```bash
docker compose config -q && docker compose config --services
```

Services déclarés : `floci`, `postgres`, `api`, `frontend`.

Pour démarrer toute la stack avec Docker Compose :

```bash
docker compose up -d --build
```

### 116. Tests d'intégration avec Floci dans GitHub Actions

**Objectif :** Exécuter les tests d'intégration Express (`PostgreSQL` + `Floci S3/SQS`) directement dans GitHub Actions à l'aide d'un `service container`, sans aucun compte AWS réel.

#### 1. Configuration des workflows GitHub Actions

- **Workflow dédié [floci-integration-tests.yml](.github/workflows/floci-integration-tests.yml)** (et job `api-tests` dans [activity-6-tests.yml](.github/workflows/activity-6-tests.yml)) :
  - Déclare le service container `floci` (`floci/floci:latest`) sur le port `4566:4566` avec le healthcheck `/usr/local/bin/healthcheck.sh`, en parallèle du service `postgres`.
  - Configure les variables d'environnement de test sans identifiants AWS réels (`FLOCI_ENABLED=true`, `FLOCI_STRICT=true`, `FLOCI_ENDPOINT=http://localhost:4566`, `AWS_EC2_METADATA_DISABLED=true`).
  - Vérifie l'état prêt de Floci (`curl -fsS http://localhost:4566/_floci/init`) puis exécute `npm test`.

#### 2. Tests d'intégration exécutés (`api/tests/floci.integration.test.js`)

- `POST /api/contact` en `multipart/form-data` avec pièce jointe : vérifie la persistance PostgreSQL, le stockage effectif de l'objet dans Floci S3 (`GetObjectCommand`) et la réception de l'événement `CONTACT_MESSAGE_CREATED` dans Floci SQS (`ReceiveMessageCommand`).
- `POST /api/contact` en JSON : vérifie l'envoi de la notification SQS avec `hasAttachment: false`.

**Résultat local équivalent (`npm run test:integration`) :** `5 passed, 5 total` (`17 passed, 17 total`).

### 117. Comparaison : Floci vs LocalStack vs Cloud AWS réel

**Objectif :** Synthétiser les différences principales entre **Floci**, **LocalStack** et le **Cloud AWS réel** afin de justifier le choix de l'outil selon le contexte (développement local, CI/CD ou production).

#### 1. Tableau comparatif

| Critère | Floci | LocalStack | Cloud AWS réel |
|---|---|---|---|
| **Licence & accès** | Open source (**MIT**), aucun compte ni token requis | Image unifiée avec compte et `LOCALSTACK_AUTH_TOKEN` requis ; gratuit uniquement en non-commercial, plans commerciaux payants | Service propriétaire managé ; compte AWS et identifiants IAM obligatoires |
| **Services** | ~35–45+ services AWS courants (S3, SQS, SNS, DynamoDB, Lambda, IAM, Secrets Manager, RDS…) | Large couverture (services de base en Free Tier ; services avancés et Cloud Pods dans les plans payants) | Catalogue complet AWS (200+ services managés et fonctionnalités complètes) |
| **Fidélité** | Bonne fidélité fonctionnelle (handlers rapides + conteneurs Docker pour Lambda/RDS), comportements IAM/limites simplifiés | Très bonne fidélité d'émulation (notamment IAM et intégrations avancées dans les éditions payantes) | **100 % réelle** (réseau, IAM strict, latence, quotas, VPC et SLA authentiques) |
| **Coût** | **Gratuit** (0 USD), sans restriction commerciale | Gratuit en usage non-commercial ; payant en entreprise (à partir d'env. 39 USD/utilisateur/mois) | Facturation à l'usage (*pay-as-you-go*) au-delà du Free Tier |
| **Usage en CI** | Idéal : `service container` léger, démarrage rapide, zéro secret/token ni compte cloud | Adapté à la CI, mais impose la gestion d'un token (`LOCALSTACK_AUTH_TOKEN`) et d'une licence en contexte professionnel | Coûteux et plus lent (authentification OIDC/IAM, délais de provisionnement, nettoyage requis) ; réservé au staging/E2E réel |

#### 2. Synthèse

- **Floci** est idéal pour le **développement local et les pipelines CI/CD** (tests d'intégration S3, SQS, DynamoDB, Lambda) grâce à sa licence MIT sans token ni coût.
- **LocalStack** convient aux équipes déjà outillées avec une **licence commerciale** ayant besoin d'émuler des services AWS spécialisés ou de partager des états (*Cloud Pods*).
- **Le Cloud AWS réel** reste indispensable pour la **pré-production, la validation IAM/réseau réelle, les tests de charge et la production**.

## XXIII. Introduction à Terraform

### 118. Installation et vérification de Terraform

**Objectif :** Installer le binaire officiel **Terraform** (`linux_amd64`) avec vérification d'intégrité SHA-256 et contrôler la version installée.

#### 1. Installation du binaire officiel

```bash
curl -fsSL -o /tmp/terraform_1.17.3_linux_amd64.zip \
  https://releases.hashicorp.com/terraform/1.17.3/terraform_1.17.3_linux_amd64.zip
curl -fsSL -o /tmp/terraform_1.17.3_SHA256SUMS \
  https://releases.hashicorp.com/terraform/1.17.3/terraform_1.17.3_SHA256SUMS

cd /tmp && grep terraform_1.17.3_linux_amd64.zip terraform_1.17.3_SHA256SUMS | sha256sum -c -
unzip -o -j /tmp/terraform_1.17.3_linux_amd64.zip terraform -d ~/.local/bin
chmod +x ~/.local/bin/terraform
```

#### 2. Vérification de l'installation

```bash
which terraform
terraform version
```

Résultat :

```text
/home/sense1/.local/bin/terraform
Terraform v1.17.3
on linux_amd64
```

#### 3. Capture d'écran

![Vérification de l'installation de Terraform](images/60-terraform-version.png)

### 119. Premier projet Terraform configuré pour Floci

**Objectif :** Créer un projet Terraform dans le dossier `terraform/` avec `providers.tf`, `main.tf`, `variables.tf` et `outputs.tf`, et configurer le provider `hashicorp/aws` pour cibler les endpoints locaux de **Floci** (`http://localhost:4566`).

#### 1. Structure et configuration du projet

- [`terraform/providers.tf`](terraform/providers.tf) : configure `hashicorp/aws` (`~> 5.0`) avec `s3_use_path_style = true`, `skip_credentials_validation = true`, `skip_metadata_api_check = true`, `skip_requesting_account_id = true` et le bloc `endpoints` pointant vers `var.floci_endpoint` (`s3`, `sqs`, `sns`, `dynamodb`, `iam`, `lambda`, `secretsmanager`, `sts`, `logs`, `cloudwatch`).
- [`terraform/variables.tf`](terraform/variables.tf) : définit `aws_region`, `floci_endpoint`, `aws_access_key`, `aws_secret_key`, `project_name`, `environment`, `s3_bucket_name`, `sqs_queue_name` et `dynamodb_table_name`.
- [`terraform/main.tf`](terraform/main.tf) : déclare un bucket S3 (`aws_s3_bucket.attachments`), une file SQS (`aws_sqs_queue.notifications`) et une table DynamoDB (`aws_dynamodb_table.contacts`).
- [`terraform/outputs.tf`](terraform/outputs.tf) : expose `floci_endpoint`, `s3_bucket_name`, `s3_bucket_arn`, `sqs_queue_url`, `sqs_queue_arn`, `dynamodb_table_name` et `dynamodb_table_arn`.

### 120. Initialisation, formatage, validation et planification Terraform

**Objectif :** Initialiser le projet Terraform, formater les fichiers HCL, valider la syntaxe et prévisualiser le plan d'exécution contre Floci.

#### 1. Commandes exécutées

```bash
cd terraform
terraform init
terraform fmt
terraform validate
terraform plan
```

#### 2. Capture du résultat

![Exécution de terraform init, fmt, validate et plan](images/61-terraform-plan.png)

**Résultat :**

- `terraform init` : provider `hashicorp/aws v5.100.0` initialisé.
- `terraform fmt` : formatage des fichiers `.tf` vérifié.
- `terraform validate` : `Success! The configuration is valid.`
- `terraform plan` : `Plan: 3 to add, 0 to change, 0 to destroy.` (`aws_s3_bucket.attachments`, `aws_sqs_queue.notifications`, `aws_dynamodb_table.contacts`).

### 121. Création automatique de ressources dans Floci avec Terraform (S3, SQS, DynamoDB)

**Objectif :** Provisionner automatiquement un bucket **S3**, une file **SQS** et une table **DynamoDB** dans **Floci** à l'aide de `terraform apply`, puis vérifier leur création via AWS CLI.

#### 1. Fichier Terraform (`terraform/main.tf`)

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

#### 2. Application et vérification des ressources

```bash
cd terraform
terraform apply -auto-approve

aws --profile floci --endpoint-url http://localhost:4566 s3 ls
aws --profile floci --endpoint-url http://localhost:4566 sqs list-queues
aws --profile floci --endpoint-url http://localhost:4566 dynamodb list-tables
```

#### 3. Capture du résultat (`terraform apply`)

![Résultat de terraform apply et vérification S3, SQS, DynamoDB dans Floci](images/62-terraform-apply.png)

**Résultat :**

- `Apply complete! Resources: 3 added, 0 changed, 0 destroyed.`
- **S3** : `devsecops-portfolio-tf-bucket` (`arn:aws:s3:::devsecops-portfolio-tf-bucket`)
- **SQS** : `http://localhost:4566/000000000000/contact-notifications-tf` (`arn:aws:sqs:us-east-1:000000000000:contact-notifications-tf`)
- **DynamoDB** : `devsecops-contacts-tf` (`arn:aws:dynamodb:us-east-1:000000000000:table/devsecops-contacts-tf`)
