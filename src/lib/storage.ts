import { randomUUID } from 'crypto';
import { mkdir, writeFile } from 'fs/promises';
import path from 'path';
import { ApiError } from './authz';

/**
 * Product images go to Vercel Blob in production (ARCHITECTURE.md, "File storage").
 *
 * Blob needs BLOB_READ_WRITE_TOKEN and a Vercel account, so it cannot run on a
 * laptop. Rather than leave image upload broken until deploy day, this picks a
 * driver from the environment: Blob when the token exists, otherwise the local
 * public/ directory in development. Production without a token is a hard error,
 * because a serverless filesystem is read-only and silently losing uploads
 * would be worse than refusing them.
 */

const MAX_BYTES = 4 * 1024 * 1024; // matches next.config.js serverActions bodySizeLimit
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
const EXTENSION: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif'
};

export type StoredFile = { url: string; driver: 'vercel-blob' | 'local' };

export function assertUploadable(file: File) {
  if (!ALLOWED_TYPES.has(file.type)) {
    throw ApiError.badRequest('Image must be a JPEG, PNG, WebP or AVIF file.');
  }
  if (file.size > MAX_BYTES) {
    throw ApiError.badRequest('Image must be 4MB or smaller.');
  }
  if (file.size === 0) {
    throw ApiError.badRequest('Image file is empty.');
  }
}

export async function storeProductImage(file: File): Promise<StoredFile> {
  assertUploadable(file);

  // Never trust the client filename — build our own from a UUID and the
  // validated content type, so a name like "../../etc/passwd" is impossible.
  const filename = `${randomUUID()}.${EXTENSION[file.type]}`;

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const { put } = await import('@vercel/blob');
    const blob = await put(`products/${filename}`, file, {
      access: 'public',
      contentType: file.type
    });
    return { url: blob.url, driver: 'vercel-blob' };
  }

  if (process.env.NODE_ENV === 'production') {
    throw ApiError.badRequest(
      'Image storage is not configured. Set BLOB_READ_WRITE_TOKEN to enable uploads.'
    );
  }

  const dir = path.join(process.cwd(), 'public', 'uploads', 'products');
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, filename), Buffer.from(await file.arrayBuffer()));

  return { url: `/uploads/products/${filename}`, driver: 'local' };
}
