const { S3Client, PutObjectCommand, GetObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');

function client() {
  return new S3Client({
    region: 'auto', endpoint: process.env.R2_ENDPOINT,
    credentials: { accessKeyId: process.env.R2_ACCESS_KEY, secretAccessKey: process.env.R2_SECRET_KEY },
  });
}

async function getSignedUploadUrl(storageKey, contentType) {
  if (!process.env.R2_ENDPOINT) {
    return { upload_url: `https://fake-storage.example.com/upload/${storageKey}?signed=FAKE&expires=900`, storage_key: storageKey };
  }
  const upload_url = await getSignedUrl(client(), new PutObjectCommand({
    Bucket: process.env.R2_BUCKET, Key: storageKey, ContentType: contentType,
  }), { expiresIn: 900 });
  return { upload_url, storage_key: storageKey };
}

async function getSignedDownloadUrl(storageKey) {
  if (!process.env.R2_ENDPOINT) return `https://fake-storage.example.com/${storageKey}?signed=1&expires=900`;
  return getSignedUrl(client(), new GetObjectCommand({ Bucket: process.env.R2_BUCKET, Key: storageKey }), { expiresIn: 900 });
}

module.exports = { getSignedUploadUrl, getSignedDownloadUrl };
