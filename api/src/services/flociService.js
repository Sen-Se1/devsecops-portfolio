const path = require("node:path");
const {
  S3Client,
  PutObjectCommand,
  HeadBucketCommand,
  CreateBucketCommand,
  GetObjectCommand,
} = require("@aws-sdk/client-s3");
const {
  SQSClient,
  SendMessageCommand,
  CreateQueueCommand,
} = require("@aws-sdk/client-sqs");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");
const { getFlociConfig } = require("../config/floci");

/**
 * Sanitizes an uploaded filename for safe S3 object key construction.
 */
function sanitizeFilename(originalName) {
  const baseName = path.basename(originalName || "attachment");
  const cleaned = baseName.replace(/[^a-zA-Z0-9._-]/g, "_");
  return cleaned || "attachment";
}

function createClients(config) {
  const clientConfig = {
    endpoint: config.endpoint,
    region: config.region,
    credentials: config.credentials,
  };

  return {
    s3Client: new S3Client({
      ...clientConfig,
      forcePathStyle: true,
    }),
    sqsClient: new SQSClient(clientConfig),
  };
}

function isMissingBucketError(err) {
  const name = err?.name || err?.Code || "";
  const status = err?.$metadata?.httpStatusCode;
  return name === "NoSuchBucket" || name === "NotFound" || status === 404;
}

function isMissingQueueError(err) {
  const name = err?.name || err?.Code || "";
  return (
    name === "QueueDoesNotExist" ||
    name === "AWS.SimpleQueueService.NonExistentQueue" ||
    String(err?.message || "").includes("NonExistentQueue")
  );
}

async function ensureBucketExists(s3Client, bucket) {
  try {
    await s3Client.send(new HeadBucketCommand({ Bucket: bucket }));
  } catch (err) {
    if (!isMissingBucketError(err)) {
      throw err;
    }

    await s3Client.send(new CreateBucketCommand({ Bucket: bucket }));
  }
}

async function uploadAttachmentToS3({ s3Client, bucket, contactId, file }) {
  const safeName = sanitizeFilename(file.originalname);
  const key = `contacts/${contactId}/${Date.now()}-${safeName}`;

  await ensureBucketExists(s3Client, bucket);

  await s3Client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: file.buffer,
      ContentType: file.mimetype,
      Metadata: {
        "contact-id": String(contactId),
        "original-filename": safeName,
      },
    }),
  );

  const presignedUrl = await getSignedUrl(
    s3Client,
    new GetObjectCommand({ Bucket: bucket, Key: key }),
    { expiresIn: 3600 },
  );

  return {
    uploaded: true,
    bucket,
    key,
    filename: safeName,
    contentType: file.mimetype,
    size: file.size,
    presignedUrl,
  };
}

async function sendContactNotification({
  sqsClient,
  config,
  contact,
  attachment,
}) {
  const payload = {
    event: "CONTACT_MESSAGE_CREATED",
    contactId: String(contact.id),
    name: contact.name,
    email: contact.email,
    messagePreview: String(contact.message || "").slice(0, 200),
    hasAttachment: Boolean(attachment && attachment.uploaded),
    attachment:
      attachment && attachment.uploaded
        ? {
            bucket: attachment.bucket,
            key: attachment.key,
            filename: attachment.filename,
            contentType: attachment.contentType,
            size: attachment.size,
          }
        : null,
    createdAt:
      contact.createdAt instanceof Date
        ? contact.createdAt.toISOString()
        : new Date().toISOString(),
  };

  let targetQueueUrl = config.sqsQueueUrl;
  const buildCommand = (queueUrl) =>
    new SendMessageCommand({
      QueueUrl: queueUrl,
      MessageBody: JSON.stringify(payload),
      MessageAttributes: {
        EventType: {
          DataType: "String",
          StringValue: "CONTACT_MESSAGE_CREATED",
        },
        HasAttachment: {
          DataType: "String",
          StringValue: String(payload.hasAttachment),
        },
      },
    });

  let result;
  try {
    result = await sqsClient.send(buildCommand(targetQueueUrl));
  } catch (err) {
    if (!isMissingQueueError(err)) {
      throw err;
    }

    const created = await sqsClient.send(
      new CreateQueueCommand({ QueueName: config.sqsQueueName }),
    );
    targetQueueUrl = created.QueueUrl || targetQueueUrl;
    result = await sqsClient.send(buildCommand(targetQueueUrl));
  }

  return {
    sent: true,
    queueName: config.sqsQueueName,
    queueUrl: targetQueueUrl,
    messageId: result.MessageId,
  };
}

/**
 * Publishes an optional contact attachment to Floci S3 and a notification
 * event to Floci SQS.
 */
async function publishContactToFloci({ contact, file }, deps = {}) {
  const config = deps.config || getFlociConfig();

  if (!config.enabled) {
    return { enabled: false };
  }

  const { s3Client, sqsClient } = deps.clients || createClients(config);
  let s3Result = file ? { uploaded: false } : null;
  let sqsResult = { sent: false };

  if (file) {
    try {
      s3Result = await uploadAttachmentToS3({
        s3Client,
        bucket: config.s3Bucket,
        contactId: String(contact.id),
        file,
      });
    } catch (err) {
      if (config.strict) {
        throw err;
      }

      console.error("Floci S3 upload failed:", err.message || err);
      s3Result = {
        uploaded: false,
        bucket: config.s3Bucket,
        error: err.message || "S3 upload failed",
      };
    }
  }

  try {
    sqsResult = await sendContactNotification({
      sqsClient,
      config,
      contact,
      attachment: s3Result,
    });
  } catch (err) {
    if (config.strict) {
      throw err;
    }

    console.error("Floci SQS notification failed:", err.message || err);
    sqsResult = {
      sent: false,
      queueName: config.sqsQueueName,
      error: err.message || "SQS notification failed",
    };
  }

  return {
    enabled: true,
    endpoint: config.endpoint,
    ...(s3Result ? { s3: s3Result } : {}),
    sqs: sqsResult,
  };
}

module.exports = {
  publishContactToFloci,
  uploadAttachmentToS3,
  sendContactNotification,
  sanitizeFilename,
  createClients,
};

