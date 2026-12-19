import { ApiError, request } from './client';
import { getSession } from './session';
import type { DiagnoseRequest, DiagnoseResponse } from '../types';

const POLL_EVERY_MS = 2_500;
const POLL_FOR_MS = 170_000; // the worker Lambda is allowed 150 s
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface DiagnoseOptions {
  signal?: AbortSignal;
}

/**
 * POST /diagnose answers 202 straight away; the agents run in a worker Lambda. So we poll
 * GET /sessions/{id} until the session is diagnosed (or failed). A repeated POST is safe: the backend
 * will not start a second worker while one is running.
 */
export async function diagnose(sessionId: string, body: DiagnoseRequest, opts: DiagnoseOptions = {}): Promise<DiagnoseResponse> {
  const images = body.faultImages?.length ? body.faultImages : body.faultImage ? [body.faultImage] : [];
  await request<{ status: string }>('/diagnose', {
    method: 'POST',
    body: {
      session_id: sessionId,
      symptoms: body.symptoms,
      language: body.language,
      ...(images.length ? { fault_images: images } : {}),
    },
    timeoutMs: 25_000,
    signal: opts.signal,
  });

  const deadline = Date.now() + POLL_FOR_MS;
  while (Date.now() < deadline) {
    await sleep(POLL_EVERY_MS);
    if (opts.signal?.aborted) throw new ApiError(0, 'ABORTED', 'Cancelled');
    let s;
    try {
      s = await getSession(sessionId, opts.signal);
    } catch (e) {
      // keep polling through blips (network, 5xx, 429), but not through "this session does not exist"
      if (e instanceof ApiError && (e.code === 'SESSION_NOT_FOUND' || e.code === 'ABORTED')) throw e;
      continue;
    }
    if (s.status === 'failed') {
      throw new ApiError(500, 'DIAGNOSIS_FAILED', s.error ?? 'The diagnosis could not be completed.');
    }
    if (s.status === 'diagnosed' && s.safety) {
      return { sessionId, diagnosis: s.diagnosis, safety: s.safety, fixSteps: s.fixSteps, followUpQuestions: s.followUpQuestions, reportAvailable: s.reportAvailable };
    }
  }
  throw new ApiError(0, 'TIMEOUT', 'The diagnosis is taking longer than expected.');
}
