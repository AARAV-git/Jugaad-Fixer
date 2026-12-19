import { mockRequest } from './mock';

const BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');
const API_KEY = import.meta.env.VITE_API_KEY ?? '';
export const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';

/** Every failed call becomes one of these, so screens handle errors in one way. */
export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
  /** True when the server or gateway gave up (timeout / overload), so a retry may well work. */
  get isTimeout(): boolean {
    return this.code === 'TIMEOUT' || this.status === 504 || this.status === 502 || this.status === 503;
  }
}

/** Stable error code for an HTTP status, used to pick translated text in the i18n files. */
export function codeForStatus(status: number): string {
  if (status === 413) return 'IMAGE_TOO_LARGE'; // API Gateway rejects bodies over 10 MB
  if (status === 429) return 'RATE_LIMITED'; // stage throttling
  if (status === 404) return 'NOT_FOUND';
  if (status === 400) return 'BAD_REQUEST';
  return `HTTP_${status}`;
}

/**
 * Backend errors are `{"error": "message"}`; API Gateway's own are `{"message": "..."}`; the older
 * contract used `{"error": {"code", "message"}}`. Accept all three.
 */
export function parseErrorBody(status: number, data: unknown, fallback: string): ApiError {
  const d = (data ?? {}) as { error?: unknown; message?: unknown };
  if (d.error && typeof d.error === 'object') {
    const e = d.error as { code?: string; message?: string };
    return new ApiError(status, e.code ?? codeForStatus(status), e.message ?? fallback);
  }
  const message = typeof d.error === 'string' ? d.error : typeof d.message === 'string' ? d.message : fallback;
  return new ApiError(status, codeForStatus(status), message);
}

interface RequestOptions {
  method?: 'GET' | 'POST';
  body?: unknown;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const method = opts.method ?? 'GET';

  if (USE_MOCK) return mockRequest<T>(path, method, opts.body);

  if (!BASE_URL) {
    throw new ApiError(
      0,
      'CONFIG_MISSING',
      'VITE_API_BASE_URL is not set. Add it in .env (local) or let the CI/CD workflow build it from the backend stack.',
    );
  }

  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (API_KEY) headers['x-api-key'] = API_KEY;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 25_000);
  opts.signal?.addEventListener('abort', () => controller.abort(), { once: true });

  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: controller.signal,
    });
  } catch (err) {
    if ((err as Error).name === 'AbortError') {
      throw new ApiError(0, opts.signal?.aborted ? 'ABORTED' : 'TIMEOUT', 'The request took too long.');
    }
    // Network down, or a CORS failure (browsers hide the details)
    throw new ApiError(0, 'NETWORK', 'Could not reach the server. Check your connection.');
  } finally {
    clearTimeout(timer);
  }

  let data: unknown = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) throw parseErrorBody(res.status, data, res.statusText || 'Request failed');
  return data as T;
}
