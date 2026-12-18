import type { CleanupBucket } from "@/db/schema";

export interface PutObjectOptions {
  contentType: string;
  customMetadata?: Record<string, string>;
}

export async function putR2Object(
  bucket: R2Bucket,
  key: string,
  body: ArrayBuffer | ArrayBufferView | ReadableStream | Blob | string,
  options: PutObjectOptions,
): Promise<R2Object> {
  return bucket.put(key, body, {
    httpMetadata: {
      contentType: options.contentType,
    },
    customMetadata: options.customMetadata,
  });
}

export async function getR2Object(bucket: R2Bucket, key: string): Promise<R2ObjectBody | null> {
  return bucket.get(key);
}

export async function deleteR2Object(bucket: R2Bucket, key: string): Promise<void> {
  await bucket.delete(key);
}

/**
 * Records a failed R2 object deletion in D1 so orphaned objects can be retried durably.
 * Uses ON CONFLICT DO UPDATE so repeated cleanup enqueues are idempotent.
 */
export async function enqueueStorageCleanup(
  d1: D1Database,
  params: {
    bucket: CleanupBucket;
    objectKey: string;
    reason: string;
    lastError?: string | null;
  },
): Promise<void> {
  const id = crypto.randomUUID();
  const now = Math.floor(Date.now() / 1000);
  await d1
    .prepare(
      `INSERT INTO storage_cleanup_queue (id, bucket, object_key, reason, attempts, last_error, created_at, next_retry_at)
       VALUES (?, ?, ?, ?, 0, ?, ?, ?)
       ON CONFLICT(object_key) DO UPDATE SET
         reason = excluded.reason,
         last_error = excluded.last_error,
         next_retry_at = excluded.next_retry_at`,
    )
    .bind(id, params.bucket, params.objectKey, params.reason, params.lastError ?? null, now, now)
    .run();
}
