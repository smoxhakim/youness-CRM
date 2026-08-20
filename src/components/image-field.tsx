'use client';

import { useState } from 'react';
import { apiFetch } from '@/lib/apiClient';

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

  async function upload(file: File) {
    setUploading(true);
    onError(null);
    try {
      const body = new FormData();
      body.append('file', file);
      // No Content-Type header: the browser must set the multipart boundary.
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
      <span className="block text-sm font-medium text-slate-700">
        {label} <span className="font-normal text-slate-400">(optional)</span>
      </span>

      <div className="flex items-center gap-3">
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="" className="h-16 w-16 rounded-lg object-cover" />
        ) : (
          <div className="h-16 w-16 rounded-lg bg-slate-100" />
        )}

        <div className="flex-1 space-y-2">
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            capture="environment"
            disabled={uploading}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void upload(file);
            }}
            className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-slate-700"
          />
          {uploading && <p className="text-xs text-slate-500">Uploading…</p>}
          {value && !uploading && (
            <button
              type="button"
              onClick={() => onChange('')}
              className="text-xs font-medium text-red-600"
            >
              Remove photo
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
