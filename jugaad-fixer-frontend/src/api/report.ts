import { ApiError, request } from './client';
import { toReport } from './adapters';
import type { Report } from '../types';

/** GET /report/{id}: only exists for sessions that were escalated (blocked). */
export async function getReport(sessionId: string): Promise<Report> {
  try {
    return toReport(await request<unknown>(`/report/${encodeURIComponent(sessionId)}`, { timeoutMs: 15_000 }));
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) {
      const code = /unknown session/i.test(e.message) ? 'SESSION_NOT_FOUND' : 'REPORT_NOT_AVAILABLE';
      throw new ApiError(404, code, e.message);
    }
    throw e;
  }
}
