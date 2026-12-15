import { DeleteObjectCommand, GetObjectCommand, HeadBucketCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getSettings } from "./settings";

async function client() {
  const s = await getSettings("storage");
  if (!s.bucket || !s.accessKeyId || !s.secretAccessKey) return null;
  const c = new S3Client({
    region: s.region || "auto",
    endpoint: s.endpoint || undefined,
    forcePathStyle: s.forcePathStyle,
    credentials: { accessKeyId: s.accessKeyId, secretAccessKey: s.secretAccessKey },
  });
  return { c, bucket: s.bucket };
}

export async function storageConfigured(): Promise<boolean> {
  return (await client()) !== null;
}

export async function presignUpload(key: string, mime: string): Promise<string | null> {
  const s = await client();
  if (!s) return null;
  return getSignedUrl(s.c, new PutObjectCommand({ Bucket: s.bucket, Key: key, ContentType: mime }), { expiresIn: 600 });
}

export async function presignDownload(key: string, filename: string): Promise<string | null> {
  const s = await client();
  if (!s) return null;
  const safe = filename.replace(/[^\w.\- ]+/g, "_");
  return getSignedUrl(
    s.c,
    new GetObjectCommand({ Bucket: s.bucket, Key: key, ResponseContentDisposition: `attachment; filename="${safe}"` }),
    { expiresIn: 300 },
  );
}

export async function deleteObject(key: string): Promise<void> {
  const s = await client();
  if (!s) return;
  await s.c.send(new DeleteObjectCommand({ Bucket: s.bucket, Key: key }));
}

export async function testStorage(): Promise<{ ok: boolean; message: string }> {
  const s = await client();
  if (!s) return { ok: false, message: "Bucket, access key and secret key are required." };
  try {
    await s.c.send(new HeadBucketCommand({ Bucket: s.bucket }));
    return { ok: true, message: `Connected to bucket "${s.bucket}".` };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message || e.name : "Could not reach the bucket." };
  }
}
