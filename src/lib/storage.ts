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

/**
 * Stores a rendered invoice PDF and returns its location.
 *
 * The returned URL is never handed to the browser. Invoices carry customer
 * details and prices, and Vercel Blob only offers public URLs, so exposing one
 * would make every invoice readable by anyone holding the link. The app streams
 * PDFs through /api/invoices/:saleId/pdf instead, which checks the session
 * first. This value is an internal storage pointer, not a share link.
 */
export async function storeInvoicePdf(pdf: Buffer, invoiceNumber: string): Promise<StoredFile> {
  const filename = `${invoiceNumber}-${randomUUID().slice(0, 8)}.pdf`;

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const { put } = await import('@vercel/blob');
    const blob = await put(`invoices/${filename}`, pdf, {
      access: 'public',
      contentType: 'application/pdf'
    });
    return { url: blob.url, driver: 'vercel-blob' };
  }

  if (process.env.NODE_ENV === 'production') {
    throw ApiError.badRequest(
      'Invoice storage is not configured. Set BLOB_READ_WRITE_TOKEN to enable PDFs.'
    );
  }

  const dir = path.join(process.cwd(), 'public', 'uploads', 'invoices');
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, filename), pdf);

  return { url: `/uploads/invoices/${filename}`, driver: 'local' };
}

/** Reads a stored PDF back, whichever driver wrote it. */
export async function readStoredPdf(url: string): Promise<Buffer | null> {
  try {
    if (url.startsWith('http')) {
      const res = await fetch(url);
      if (!res.ok) return null;
      return Buffer.from(await res.arrayBuffer());
    }
    const { readFile } = await import('fs/promises');
    return await readFile(path.join(process.cwd(), 'public', url));
  } catch {
    // A missing or unreadable file is not fatal: the caller re-renders it.
    return null;
  }
}
