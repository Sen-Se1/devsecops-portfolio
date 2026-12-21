/**
 * Returns the runtime configuration for local AWS emulation via Floci.
 */
function getFlociConfig() {
  const endpoint = (
    process.env.FLOCI_ENDPOINT ||
    process.env.AWS_ENDPOINT_URL ||
    "http://localhost:4566"
  ).replace(/\/+$/, "");

  const sqsQueueName =
    process.env.FLOCI_SQS_QUEUE_NAME || "contact-notifications";

  const sqsQueueUrl =
    process.env.FLOCI_SQS_QUEUE_URL ||
    `${endpoint}/000000000000/${sqsQueueName}`;

  let enabled;
  if (process.env.FLOCI_ENABLED === "false") {
    enabled = false;
  } else if (process.env.FLOCI_ENABLED === "true") {
    enabled = true;
  } else {
    enabled = process.env.NODE_ENV !== "test";
  }

  return {
    enabled,
    strict: process.env.FLOCI_STRICT === "true",
    endpoint,
    region: process.env.AWS_REGION || "us-east-1",
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID || "test",
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || "test",
    },
    s3Bucket: process.env.FLOCI_S3_BUCKET || "devsecops-portfolio-bucket",
    sqsQueueName,
    sqsQueueUrl,
  };
}

module.exports = { getFlociConfig };

