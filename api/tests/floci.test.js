const request = require("supertest");
const {
  S3Client,
  PutObjectCommand,
  HeadBucketCommand,
  CreateBucketCommand,
} = require("@aws-sdk/client-s3");
const {
  SQSClient,
  SendMessageCommand,
  CreateQueueCommand,
} = require("@aws-sdk/client-sqs");

const app = require("../src/app");
const prisma = require("../src/db");
const flociService = require("../src/services/flociService");

describe("Floci S3 & SQS service", () => {
  const baseConfig = {
    enabled: true,
    strict: false,
    endpoint: "http://localhost:4566",
    region: "us-east-1",
    credentials: { accessKeyId: "test", secretAccessKey: "test" },
    s3Bucket: "devsecops-portfolio-bucket",
    sqsQueueName: "contact-notifications",
    sqsQueueUrl: "http://localhost:4566/000000000000/contact-notifications",
  };

  test("sanitizeFilename strips path traversal and unsafe characters", () => {
    expect(flociService.sanitizeFilename("../../secret file (1).pdf")).toBe(
      "secret_file__1_.pdf",
    );
    expect(flociService.sanitizeFilename("")).toBe("attachment");
  });

  test("publishContactToFloci returns enabled:false when disabled", async () => {
    const result = await flociService.publishContactToFloci(
      {
        contact: {
          id: "1",
          name: "Alice",
          email: "alice@example.com",
          message: "Hello",
        },
      },
      { config: { ...baseConfig, enabled: false } },
    );

    expect(result).toEqual({ enabled: false });
  });

  test("publishContactToFloci uploads attachment to S3 and sends SQS notification", async () => {
    const s3Commands = [];
    const sqsCommands = [];

    const realS3Client = new S3Client({
      endpoint: baseConfig.endpoint,
      region: baseConfig.region,
      credentials: baseConfig.credentials,
      forcePathStyle: true,
    });
    jest.spyOn(realS3Client, "send").mockImplementation(async (command) => {
      s3Commands.push(command);
      if (command instanceof HeadBucketCommand) {
        const err = new Error("NotFound");
        err.name = "NotFound";
        throw err;
      }
      return {};
    });

    const realSqsClient = new SQSClient({
      endpoint: baseConfig.endpoint,
      region: baseConfig.region,
      credentials: baseConfig.credentials,
    });
    jest.spyOn(realSqsClient, "send").mockImplementation(async (command) => {
      sqsCommands.push(command);
      return { MessageId: "msg-12345" };
    });

    const result = await flociService.publishContactToFloci(
      {
        contact: {
          id: "42",
          name: "Houssem",
          email: "houssem@example.com",
          message: "Contact with attachment",
          createdAt: new Date("2026-12-10T19:00:00.000Z"),
        },
        file: {
          originalname: "cv-devsecops.pdf",
          mimetype: "application/pdf",
          size: 20,
          buffer: Buffer.from("%PDF-1.4 demo content"),
        },
      },
      {
        config: baseConfig,
        clients: { s3Client: realS3Client, sqsClient: realSqsClient },
      },
    );

    expect(s3Commands.some((cmd) => cmd instanceof CreateBucketCommand)).toBe(
      true,
    );
    expect(s3Commands.some((cmd) => cmd instanceof PutObjectCommand)).toBe(
      true,
    );
    expect(sqsCommands).toHaveLength(1);
    expect(sqsCommands[0]).toBeInstanceOf(SendMessageCommand);

    const sentBody = JSON.parse(sqsCommands[0].input.MessageBody);
    expect(sentBody.event).toBe("CONTACT_MESSAGE_CREATED");
    expect(sentBody.contactId).toBe("42");
    expect(sentBody.hasAttachment).toBe(true);
    expect(sentBody.attachment.filename).toBe("cv-devsecops.pdf");

    expect(result.enabled).toBe(true);
    expect(result.s3.uploaded).toBe(true);
    expect(result.s3.bucket).toBe("devsecops-portfolio-bucket");
    expect(result.s3.key).toMatch(/^contacts\/42\/\d+-cv-devsecops\.pdf$/);
    expect(result.sqs).toEqual({
      sent: true,
      queueName: "contact-notifications",
      queueUrl: baseConfig.sqsQueueUrl,
      messageId: "msg-12345",
    });
  });

  test("sendContactNotification creates SQS queue if missing and retries", async () => {
    const sqsClient = {
      send: jest
        .fn()
        .mockRejectedValueOnce(
          Object.assign(new Error("QueueDoesNotExist"), {
            name: "QueueDoesNotExist",
          }),
        )
        .mockResolvedValueOnce({
          QueueUrl: "http://localhost:4566/000000000000/contact-notifications",
        })
        .mockResolvedValueOnce({ MessageId: "msg-retry-1" }),
    };

    const result = await flociService.sendContactNotification({
      sqsClient,
      config: baseConfig,
      contact: {
        id: "7",
        name: "Test",
        email: "test@example.com",
        message: "Queue auto creation test",
      },
      attachment: null,
    });

    expect(sqsClient.send).toHaveBeenCalledTimes(3);
    expect(sqsClient.send.mock.calls[1][0]).toBeInstanceOf(CreateQueueCommand);
    expect(result.messageId).toBe("msg-retry-1");
  });

  test("publishContactToFloci throws when strict mode is enabled", async () => {
    const mockS3Client = { send: jest.fn() };
    const mockSqsClient = {
      send: jest.fn().mockRejectedValue(new Error("Connection refused")),
    };

    await expect(
      flociService.publishContactToFloci(
        {
          contact: {
            id: "9",
            name: "Strict",
            email: "strict@example.com",
            message: "Should fail",
          },
        },
        {
          config: { ...baseConfig, strict: true },
          clients: { s3Client: mockS3Client, sqsClient: mockSqsClient },
        },
      ),
    ).rejects.toThrow("Connection refused");
  });
});

describe("POST /api/contact multipart & Floci controller flow", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test("POST /api/contact accepts multipart/form-data with attachment and calls Floci", async () => {
    const createSpy = jest
      .spyOn(prisma.contactMessage, "create")
      .mockResolvedValue({
        id: BigInt(101),
        name: "Floci User",
        email: "floci@example.com",
        createdAt: new Date("2026-12-10T19:30:00.000Z"),
      });

    const flociSpy = jest
      .spyOn(flociService, "publishContactToFloci")
      .mockResolvedValue({
        enabled: true,
        endpoint: "http://localhost:4566",
        s3: {
          uploaded: true,
          bucket: "devsecops-portfolio-bucket",
          key: "contacts/101/report.txt",
          filename: "report.txt",
          contentType: "text/plain",
          size: 13,
        },
        sqs: {
          sent: true,
          queueName: "contact-notifications",
          queueUrl: "http://localhost:4566/000000000000/contact-notifications",
          messageId: "mock-sqs-id",
        },
      });

    const response = await request(app)
      .post("/api/contact")
      .field("name", "Floci User")
      .field("email", "floci@example.com")
      .field("message", "Testing multipart upload to Floci S3 and SQS.")
      .attach("attachment", Buffer.from("Floci attachment"), {
        filename: "report.txt",
        contentType: "text/plain",
      });

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.data.id).toBe("101");
    expect(response.body.data.floci.s3.uploaded).toBe(true);
    expect(response.body.data.floci.sqs.sent).toBe(true);
    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(flociSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        contact: expect.objectContaining({ id: "101", name: "Floci User" }),
        file: expect.objectContaining({ originalname: "report.txt" }),
      }),
    );
  });

  test("POST /api/contact rejects unsupported attachment MIME types", async () => {
    const response = await request(app)
      .post("/api/contact")
      .field("name", "Bad File")
      .field("email", "bad@example.com")
      .field("message", "Should reject executable")
      .attach("attachment", Buffer.from("MZ"), {
        filename: "malware.exe",
        contentType: "application/x-msdownload",
      });

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(response.body.error.message).toMatch(/Unsupported attachment type/i);
  });
});
