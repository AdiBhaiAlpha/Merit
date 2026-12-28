import { S3Client, GetObjectCommand, PutObjectCommand, HeadObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

// Server-only R2 client (AWS S3-compatible API). Supply credentials through
// deployment/local environment variables; never commit access keys.
let client = null;
export const R2_ACCOUNT_ID = process.env.R2_ACCOUNT_ID || '';
export const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID || '';
export const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY || '';
export const R2_BUCKET_NAME = process.env.R2_BUCKET_NAME || 'merit-reels';
export const R2_PUBLIC_BASE_URL = process.env.R2_PUBLIC_BASE_URL || '';

export function r2Configured() {
  return Boolean(R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY && R2_BUCKET_NAME);
}
export function getR2() {
  if (client) return client;
  client = new S3Client({
    region: 'auto',
    endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: R2_ACCESS_KEY_ID,
      secretAccessKey: R2_SECRET_ACCESS_KEY,
    },
  });
  return client;
}
export const r2Bucket = () => R2_BUCKET_NAME;
export const MAX_VIDEO_BYTES = () => 60 * 1024 * 1024;
export const MAX_DURATION_SEC = 30;

export async function presignPut(objectKey, contentType, expiresIn = 600) {
  const cmd = new PutObjectCommand({ Bucket: r2Bucket(), Key: objectKey, ContentType: contentType });
  return getSignedUrl(getR2(), cmd, { expiresIn });
}
export async function presignGet(objectKey, expiresIn = 45 * 60) {
  const cmd = new GetObjectCommand({ Bucket: r2Bucket(), Key: objectKey });
  return getSignedUrl(getR2(), cmd, { expiresIn });
}
export async function headObject(objectKey) {
  return getR2().send(new HeadObjectCommand({ Bucket: r2Bucket(), Key: objectKey }));
}
export async function deleteObject(objectKey) {
  return getR2().send(new DeleteObjectCommand({ Bucket: r2Bucket(), Key: objectKey }));
}
