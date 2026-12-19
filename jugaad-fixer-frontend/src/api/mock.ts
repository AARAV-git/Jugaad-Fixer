// Fake backend for VITE_USE_MOCK=true. It speaks the REAL wire format (snake_case, 0-1 scores, 202 + polling),
// so the adapters and the polling loop are exercised exactly as in production.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { ApiError } from './client';

interface MockSession {
  session_id: string;
  appliance: any;
  language: string;
  symptoms?: string;
  readyAt?: number;
  result?: any;
  report?: any;
}

const sessions = new Map<string, MockSession>();
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const CATALOG: Record<string, any> = {
  AW15V: { brand: 'AquaWarm', model: 'AW-15V', type: 'geyser', specs: { capacity_l: 15, power_w: 2000, voltage: '230V' }, manual: 'geyser.md' },
  JM500: { brand: 'JugaadMix', model: 'JM-500', type: 'mixer', specs: { power_w: 500, jars: 3, voltage: '230V' }, manual: 'mixer.md' },
  AK1200: { brand: 'AirKing', model: 'AK-1200', type: 'fan', specs: { sweep_mm: 1200 }, manual: 'fan.md' },
};
const norm = (s: string) => (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const DANGER = /spark|burn|smell|shock|smoke|fire|current|gas|जल|चिंगारी|धुआं|करंट/i;

function decide(s: MockSession) {
  const text = s.symptoms ?? '';
  const type = s.appliance.type;
  if (DANGER.test(text)) {
    return {
      decision: 'block', headline: 'Do not fix this yourself - call a technician', confidence_score: 0.88, risk_score: 0.93,
      likely_fault: 'Heating element short-circuit', summary: '', fix_steps: [], questions: [],
      block_reason: 'Burning smell, sparks or shocks point to a live electrical fault. Opening the unit could cause a fatal shock.', language: s.language,
    };
  }
  if (text.trim().length < 20) {
    return {
      decision: 'needs_info', headline: 'Not sure yet - I need a little more information', confidence_score: 0.35, risk_score: 0.15,
      likely_fault: 'Unknown', summary: 'There is not enough detail to say what is wrong.', fix_steps: [],
      questions: ['Where exactly is the problem (which part)?', 'When did it start, and does it happen all the time?'], block_reason: '', language: s.language,
    };
  }
  return {
    decision: 'allow', headline: 'Safe to fix yourself - follow these steps', confidence_score: 0.86, risk_score: 0.12,
    likely_fault: type === 'mixer' ? 'Worn jar gasket' : 'Loose fitting',
    summary: 'The rubber seal is worn. Replacing it is low risk when the unit is unplugged.',
    fix_steps: ['Unplug the appliance and let it cool.', 'Unscrew the blade base from the jar.', 'Remove the old rubber ring and fit a new one.', 'Refit the base, add water and check for leaks.'],
    questions: [], block_reason: '', language: s.language,
  };
}

function buildReport(s: MockSession) {
  const r = s.result;
  const why = [r.block_reason];
  return {
    title: 'Jugaad Fixer - technician escalation report', generated_at: new Date().toISOString(), session_id: s.session_id,
    appliance: { brand: s.appliance.brand, model: s.appliance.model, type: s.appliance.type },
    likely_fault: r.likely_fault, confidence_score: r.confidence_score, risk_score: r.risk_score, decision: 'block',
    why_escalated: why, customer_description: s.symptoms ?? '', observations_from_photo: ['(mock) no photo analysed'], image_urls: [],
    cost_estimate: { min_inr: 300, max_inr: 800, is_estimate: true, note: 'Rough visit-and-repair range. Not a quote; the technician will confirm after inspection.' },
    share_text: `*Jugaad Fixer - service request*\nAppliance: ${s.appliance.brand} ${s.appliance.model} (${s.appliance.type})\nLikely fault: ${r.likely_fault}\nWhy a technician is needed:\n- ${r.block_reason}`,
  };
}

export async function mockRequest<T>(path: string, method: string, body: unknown): Promise<T> {
  await wait(250);
  const b = (body ?? {}) as Record<string, any>;

  if (path === '/identify' && method === 'POST') {
    const model = b.model_number ? norm(b.model_number) : b.image_base64 ? 'AW15V' : ''; // a photo "reads" as the geyser sticker
    let appliance = CATALOG[model];
    if (!appliance && b.appliance_type) {
      appliance = { brand: b.brand || 'Generic', model: b.model_number || 'Standard', type: b.appliance_type, specs: {}, manual: '' };
    }
    if (!appliance) return { found: false, candidates: [b.model_number].filter(Boolean), message: 'I could not match this appliance. Try AW-15V, JM-500 or AK-1200.' } as T;
    const id = Math.random().toString(16).slice(2, 12);
    sessions.set(id, { session_id: id, appliance, language: b.language ?? 'en' });
    return { found: true, session_id: id, appliance, language: b.language ?? 'en' } as T;
  }

  if (path === '/diagnose' && method === 'POST') {
    const s = sessions.get(b.session_id);
    if (!s) throw new ApiError(404, 'NOT_FOUND', 'Unknown session_id');
    s.symptoms = b.symptoms ?? '';
    s.language = b.language ?? s.language;
    s.result = undefined;
    s.report = undefined;
    s.readyAt = Date.now() + 2800; // "the worker is busy" for ~3 s, like the real pipeline (just faster)
    return { session_id: s.session_id, status: 'processing' } as T;
  }

  let m = path.match(/^\/sessions\/([^/]+)$/);
  if (m && method === 'GET') {
    const s = sessions.get(decodeURIComponent(m[1]));
    if (!s) throw new ApiError(404, 'NOT_FOUND', 'Unknown session_id');
    const view: any = { session_id: s.session_id, status: 'identified', language: s.language, symptoms: s.symptoms ?? '', appliance: s.appliance };
    if (s.readyAt) {
      if (Date.now() < s.readyAt) view.status = 'processing';
      else {
        s.result ??= decide(s);
        if (s.result.decision === 'block') s.report ??= buildReport(s);
        view.status = 'diagnosed';
        view.result = { ...s.result, report_available: s.result.decision === 'block' };
      }
    }
    return view as T;
  }

  m = path.match(/^\/report\/([^/]+)$/);
  if (m && method === 'GET') {
    const s = sessions.get(decodeURIComponent(m[1]));
    if (!s) throw new ApiError(404, 'NOT_FOUND', 'Unknown session_id');
    if (!s.report) throw new ApiError(404, 'NOT_FOUND', 'No technician report: this session was not escalated');
    return s.report as T;
  }

  throw new ApiError(404, 'NOT_FOUND', `Unknown mock route ${method} ${path}`);
}
