/**
 * Thin fetch wrapper for client components. Surfaces the API's own error
 * message (routes return `{ error, code }` via handleRouteError) instead of a
 * generic "request failed", so a 409 duplicate email reads as one in the UI.
 */
export class ApiClientError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers
    }
  });

  const payload = await res.json().catch(() => null);

  if (!res.ok) {
    throw new ApiClientError(
      res.status,
      payload?.error ?? `Request failed (${res.status})`,
      payload?.code
    );
  }

  return payload as T;
}

export type Employee = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: 'SUPER_ADMIN' | 'EMPLOYEE';
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
};
