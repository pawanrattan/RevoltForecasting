import { S3Client } from '@aws-sdk/client-s3';

// Initialize S3 Client
// Credentials and region can be populated automatically if AWS_REGION, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY are in the environment.
export const s3Client = new S3Client({
    region: process.env.AWS_REGION || 'ap-south-1'
});
