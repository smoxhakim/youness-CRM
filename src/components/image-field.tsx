'use client';

import { useState } from 'react';
import { apiFetch } from '@/lib/apiClient';

// Mirrors src/lib/storage.ts so the user gets a clear message before upload.
const MAX_BYTES = 4 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
const MAX_SIDE = 1600;
const JPEG_QUALITY = 0.8;

/**
 * Downscales a photo so its longest side is at most MAX_SIDE and re-encodes it
 * as JPEG. Phone photos are routinely over the 4MB upload limit. An image that
 * is already small enough is returned as is, so a PNG logo keeps its
 * transparency. Throws if the browser cannot decode or encode the image; the
 * caller then uploads the original.
 */
async function shrinkImage(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  try {
    const longest = Math.max(bitmap.width, bitmap.height);
    if (longest <= MAX_SIDE && file.size <= MAX_BYTES) return file;

    const scale = Math.min(1, MAX_SIDE / longest);
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is not available.');
    // JPEG has no alpha channel: paint white so transparent areas are not black.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY)
    );
    if (!blob) throw new Error('Could not encode the image.');

    const name = file.name.replace(/\.[^.]+$/, '') + '.jpg';
    return new File([blob], name, { type: 'image/jpeg' });
  } finally {
    bitmap.close();
  }
}

export function ImageField({
  value,
  onChange,
  onError,
  label = 'Photo'
}: {
  value: string;
  onChange: (url: string) => void;
  onError: (message: string | null) => void;
  label?: string;
}) {
  const [uploading, setUploading] = useState(false);

  async function upload(original: File) {
    onError(null);

    if (!ALLOWED_TYPES.includes(original.type)) {
      onError('Wrong file type. Choose a JPEG, PNG, WebP or AVIF image.');
      return;
    }

    setUploading(true);
    try {
      let file = original;
      try {
        file = await shrinkImage(original);
      } catch {
        // Shrinking is best effort: fall back to the original file.
        file = original;
      }

      if (file.size > MAX_BYTES) {
        const mb = (file.size / (1024 * 1024)).toFixed(1);
        onError(`Image is too large (${mb}MB). The limit is 4MB; choose a smaller photo.`);
        return;
      }

      const body = new FormData();
      body.append('file', file);
      // apiFetch leaves Content-Type unset for FormData so the browser adds the boundary.
      const stored = await apiFetch<{ url: string }>('/api/uploads', { method: 'POST', body });
      onChange(stored.url);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-1.5">
      <span className="block text-sm font-medium text-ink">
        {label} <span className="font-normal text-faint">(optional)</span>
      </span>

      <div className="flex items-center gap-3">
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="Uploaded preview" className="h-16 w-16 rounded object-cover" />
        ) : (
          <div className="h-16 w-16 rounded bg-panel-2" />
        )}

        <div className="flex-1 space-y-2">
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            capture="environment"
            disabled={uploading}
            onChange={(e) => {
              const file = e.target.files?.[0];
              // Reset so picking the same file again after an error retries.
              e.target.value = '';
              if (file) void upload(file);
            }}
            className="block w-full text-sm text-muted file:mr-3 file:rounded file:border-0 file:bg-panel-2 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-ink"
          />
          {uploading && <p className="text-xs text-muted">Uploading…</p>}
          {value && !uploading && (
            <button
              type="button"
              onClick={() => onChange('')}
              className="text-xs font-medium text-danger-text"
            >
              Remove photo
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
