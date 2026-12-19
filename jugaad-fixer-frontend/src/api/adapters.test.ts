import { describe, expect, it } from 'vitest';
import { parseErrorBody } from './client';
import { pct, toDecision, toIdentify, toReport, toResult, toSession } from './adapters';

describe('decision mapping', () => {
  it('maps needs_info to need_more_info', () => {
    expect(toDecision('allow')).toBe('allow');
    expect(toDecision('needs_info')).toBe('need_more_info');
    expect(toDecision('block')).toBe('block');
  });
  it('fails closed: anything unrecognised is shown as block', () => {
    expect(toDecision(undefined)).toBe('block');
    expect(toDecision('safe-ish')).toBe('block');
  });
});

describe('scores', () => {
  it('converts 0-1 to a clamped 0-100 integer', () => {
    expect(pct(0.856)).toBe(86);
    expect(pct(1.4)).toBe(100);
    expect(pct(-1)).toBe(0);
    expect(pct('x')).toBe(0);
    expect(pct(undefined)).toBe(0);
  });
});

describe('identify', () => {
  it('maps a match', () => {
    const r = toIdentify({ found: true, session_id: 's1', appliance: { brand: 'JugaadMix', model: 'JM-500', type: 'mixer', specs: { jars: 3 } } });
    expect(r).toMatchObject({ found: true, sessionId: 's1', appliance: { brand: 'JugaadMix', model: 'JM-500', type: 'mixer' } });
  });
  it('keeps found=false with its message and candidates', () => {
    const r = toIdentify({ found: false, candidates: ['X1'], message: 'not matched' });
    expect(r).toMatchObject({ found: false, message: 'not matched', candidates: ['X1'] });
    expect(r.appliance).toBeUndefined();
  });
});

describe('result', () => {
  it('allow: summary is the reason, steps are kept', () => {
    const r = toResult({ decision: 'allow', likely_fault: 'Worn gasket', confidence_score: 0.9, risk_score: 0.1, summary: 'Low risk.', fix_steps: ['a', 'b'] });
    expect(r.safety).toEqual({ decision: 'allow', riskScore: 10, reason: 'Low risk.' });
    expect(r.diagnosis).toEqual({ fault: 'Worn gasket', confidence: 90 });
    expect(r.fixSteps).toEqual(['a', 'b']);
  });
  it('block: block_reason is the reason and fix steps are dropped even if present', () => {
    const r = toResult({ decision: 'block', block_reason: 'Live electricity.', summary: 'ignored', fix_steps: ['do not show'], report_available: true });
    expect(r.safety?.reason).toBe('Live electricity.');
    expect(r.fixSteps).toEqual([]);
    expect(r.reportAvailable).toBe(true);
  });
  it('needs_info carries the questions', () => {
    const r = toResult({ decision: 'needs_info', questions: ['Where?'], summary: 'Not enough detail.' });
    expect(r.safety?.decision).toBe('need_more_info');
    expect(r.followUpQuestions).toEqual(['Where?']);
  });
});

describe('session', () => {
  it('processing has no result yet', () => {
    const s = toSession({ session_id: 's1', status: 'processing', symptoms: 'leaks', appliance: { brand: 'B', model: 'M', type: 'mixer' } });
    expect(s.status).toBe('processing');
    expect(s.safety).toBeUndefined();
  });
  it('diagnosed exposes the result', () => {
    const s = toSession({ session_id: 's1', status: 'diagnosed', result: { decision: 'block', block_reason: 'No.', report_available: true } });
    expect(s.safety?.decision).toBe('block');
  });
  it('failed keeps the error text', () => {
    expect(toSession({ session_id: 's1', status: 'failed', error: 'try again' }).error).toBe('try again');
  });
});

describe('report', () => {
  it('maps the technician report', () => {
    const r = toReport({
      session_id: 's1', appliance: { brand: 'AquaWarm', model: 'AW-15V', type: 'geyser' }, customer_description: 'shock',
      likely_fault: 'Element short', confidence_score: 0.88, risk_score: 0.93, decision: 'block', why_escalated: ['Live electricity.', 'Hot water pressure.'],
      observations_from_photo: ['scorch mark'], image_urls: ['https://x/y.jpg'], share_text: 'hello', generated_at: '2026-12-19T10:00:00Z',
      cost_estimate: { min_inr: 300, max_inr: 800, is_estimate: true, note: 'estimate' },
    });
    expect(r).toMatchObject({ sessionId: 's1', confidence: 88, riskScore: 93, decision: 'block', reportedSymptoms: 'shock', shareText: 'hello' });
    expect(r.escalationReason).toBe('Live electricity. Hot water pressure.');
    expect(r.cost).toEqual({ minInr: 300, maxInr: 800, note: 'estimate' });
  });
});

describe('error bodies', () => {
  it('reads {error: "message"} from our Lambdas', () => {
    const e = parseErrorBody(400, { error: 'image is empty' }, 'Bad');
    expect(e).toMatchObject({ status: 400, code: 'BAD_REQUEST', message: 'image is empty' });
  });
  it("reads API Gateway's own {message} errors and maps throttling and size limits", () => {
    expect(parseErrorBody(429, { message: 'Too Many Requests' }, '').code).toBe('RATE_LIMITED');
    expect(parseErrorBody(413, { message: 'Request Entity Too Large' }, '').code).toBe('IMAGE_TOO_LARGE');
  });
  it('still reads the old {error:{code,message}} shape', () => {
    expect(parseErrorBody(404, { error: { code: 'SESSION_NOT_FOUND', message: 'gone' } }, '').code).toBe('SESSION_NOT_FOUND');
  });
  it('treats 502/503/504 as timeouts worth retrying', () => {
    expect(parseErrorBody(504, null, 'x').isTimeout).toBe(true);
    expect(parseErrorBody(400, null, 'x').isTimeout).toBe(false);
  });
});
