import { ApiError, request } from './client';
import { toSession } from './adapters';
import type { Session } from '../types';

/** GET /sessions/{id}: restores state after a refresh and is what diagnose() polls. */
export async function getSession(sessionId: string, signal?: AbortSignal): Promise<Session> {
  try {
    return toSession(await request<unknown>(`/sessions/${encodeURIComponent(sessionId)}`, { timeoutMs: 15_000, signal }));
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) throw new ApiError(404, 'SESSION_NOT_FOUND', e.message);
    throw e;
  }
}
