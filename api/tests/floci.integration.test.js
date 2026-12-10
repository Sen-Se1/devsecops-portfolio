const request = require("supertest");
const {
  S3Client,
  GetObjectCommand,
  DeleteObjectCommand,
} = require("@aws-sdk/client-s3");
const {
  SQSClient,
  ReceiveMessageCommand,
  DeleteMessageCommand,
} = require("@aws-sdk/client-sqs");

const app = require("../src/app");
const prisma = require("../src/db");
const { getFlociConfig } = require("../src/config/floci");

const runIntegration = process.env.FLOCI_ENABLED === "true";
const describeFloci = runIntegration ? describe : describe.skip;

async function drainAndFindMessage(sqsClient, queueUrl, contactId) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const response = await sqsClient.send(
      new ReceiveMessageCommand({
        QueueUrl: queueUrl,
        MaxNumberOfMessages: 10,
        WaitTimeSeconds: 1,
        MessageAttributeNames: ["All"],
      }),
    );

    const messages = response.Messages || [];
    for (const msg of messages) {
      await sqsClient.send(
        new DeleteMessageCommand({
          QueueUrl: queueUrl,
          ReceiptHandle: msg.ReceiptHandle,
        }),
      );

      const parsed = JSON.parse(msg.Body);
      if (parsed.contactId === String(contactId)) {
        return { message: msg, body: parsed };
      }
    }
  }

  return null;
}

describeFloci("Integration: Express API -> PostgreSQL & Floci (S3 + SQS)", () => {
  const config = getFlociConfig();
  const s3Client = new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    credentials: config.credentials,
    forcePathStyle: true,
  });
  const sqsClient = new SQSClient({
    endpoint: config.endpoint,
    region: config.region,
    credentials: config.credentials,
  });

  let createdMessageId;
  let uploadedS3Key;

  afterEach(async () => {
    if (uploadedS3Key) {
      await s3Client
        .send(
          new DeleteObjectCommand({
            Bucket: config.s3Bucket,
            Key: uploadedS3Key,
          }),
        )
        .catch(() => {});
      uploadedS3Key = undefined;
    }

    if (createdMessageId !== undefined) {
      await prisma.contactMessage.deleteMany({
        where: { id: createdMessageId },
      });
      createdMessageId = undefined;
    }
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  test("POST /api/contact saves message in PostgreSQL, uploads attachment to Floci S3, and sends SQS notification", async () => {
    const fileContent = "CI integration attachment content for Floci S3";
    const response = await request(app)
      .post("/api/contact")
      .field("name", "CI Floci Integration")
      .field("email", `ci-floci-${Date.now()}@example.com`)
      .field("message", "Testing Express -> PostgreSQL + Floci S3 + SQS in CI.")
      .attach("attachment", Buffer.from(fileContent), {
        filename: "ci-attachment.txt",
        contentType: "text/plain",
      });

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.data.id).toBeDefined();

    createdMessageId = BigInt(response.body.data.id);

    const { floci } = response.body.data;
    expect(floci.enabled).toBe(true);
    expect(floci.s3.uploaded).toBe(true);
    expect(floci.s3.bucket).toBe(config.s3Bucket);
    expect(floci.sqs.sent).toBe(true);
    expect(floci.sqs.messageId).toBeDefined();

    uploadedS3Key = floci.s3.key;

    // Verify S3 object actually exists in Floci with the exact payload
    const s3Object = await s3Client.send(
      new GetObjectCommand({
        Bucket: config.s3Bucket,
        Key: uploadedS3Key,
      }),
    );
    const storedBody = await s3Object.Body.transformToString();
    expect(storedBody).toBe(fileContent);

    // Verify SQS notification actually arrived in Floci queue
    const received = await drainAndFindMessage(
      sqsClient,
      floci.sqs.queueUrl,
      response.body.data.id,
    );
    expect(received).not.toBeNull();
    expect(received.body.event).toBe("CONTACT_MESSAGE_CREATED");
    expect(received.body.hasAttachment).toBe(true);
    expect(received.body.attachment.key).toBe(uploadedS3Key);
    expect(received.message.MessageAttributes.EventType.StringValue).toBe(
      "CONTACT_MESSAGE_CREATED",
    );
  });

  test("POST /api/contact JSON request sends SQS notification without S3 upload", async () => {
    const response = await request(app)
      .post("/api/contact")
      .send({
        name: "CI Floci JSON",
        email: `ci-json-${Date.now()}@example.com`,
        message: "Testing JSON contact notification via Floci SQS.",
      });

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);

    createdMessageId = BigInt(response.body.data.id);

    const { floci } = response.body.data;
    expect(floci.enabled).toBe(true);
    expect(floci.s3).toBeUndefined();
    expect(floci.sqs.sent).toBe(true);

    const received = await drainAndFindMessage(
      sqsClient,
      floci.sqs.queueUrl,
      response.body.data.id,
    );
    expect(received).not.toBeNull();
    expect(received.body.event).toBe("CONTACT_MESSAGE_CREATED");
    expect(received.body.hasAttachment).toBe(false);
    expect(received.body.attachment).toBeNull();
  });
});

