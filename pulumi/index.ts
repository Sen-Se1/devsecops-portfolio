import * as pulumi from "@pulumi/pulumi";
import * as aws from "@pulumi/aws";

const config = new pulumi.Config();
const awsRegion = config.get("awsRegion") ?? "us-east-1";
const flociEndpoint = config.get("flociEndpoint") ?? "http://localhost:4566";
const bucketName = config.get("bucketName") ?? "devsecops-portfolio-pulumi-bucket";

const flociCredentials = process.env.AWS_ACCESS_KEY_ID ?? "test";
const flociSecret = process.env.AWS_SECRET_ACCESS_KEY ?? "test";

const flociProvider = new aws.Provider("floci", {
  region: awsRegion as aws.Region,
  accessKey: flociCredentials,
  secretKey: flociSecret,
  s3UsePathStyle: true,
  skipCredentialsValidation: true,
  skipMetadataApiCheck: true,
  skipRequestingAccountId: true,
  endpoints: [{ s3: flociEndpoint }],
});

const bucket = new aws.s3.BucketV2(
  "pulumi-demo-bucket",
  {
    bucket: bucketName,
    forceDestroy: true,
    tags: {
      Project: "devsecops-portfolio",
      ManagedBy: "Pulumi",
    },
  },
  { provider: flociProvider },
);

new aws.s3.BucketPublicAccessBlock(
  "pulumi-demo-bucket-pab",
  {
    bucket: bucket.id,
    blockPublicAcls: true,
    blockPublicPolicy: true,
    ignorePublicAcls: true,
    restrictPublicBuckets: true,
  },
  { provider: flociProvider },
);

export const s3BucketName = bucket.bucket;
export const s3BucketArn = bucket.arn;
export const endpoint = flociEndpoint;

