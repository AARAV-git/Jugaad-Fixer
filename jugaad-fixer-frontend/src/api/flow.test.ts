// Runs the real client + adapters + polling loop against the contract-faithful mock (fake timers).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('VITE_USE_MOCK', 'true');
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

async function load() {
  const [appliance, diag, report, session, client] = await Promise.all([
    import('./appliance'), import('./diagnose'), import('./report'), import('./session'), import('./client'),
  ]);
  return { ...appliance, ...diag, ...report, ...session, ApiError: client.ApiError };
}

/** Let fake time run until the promise settles. */
async function settle<T>(p: Promise<T>): Promise<T> {
  let done = false, value: T | undefined, error: unknown;
  p.then((v) => { value = v; done = true; }, (e) => { error = e; done = true; });
  for (let i = 0; i < 60 && !done; i++) await vi.advanceTimersByTimeAsync(500);
  if (!done) throw new Error('promise did not settle');
  if (error) throw error;
  return value as T;
}

describe('whole flow against the mock backend', () => {
  it('blocked: shock symptoms -> block, no steps, technician report', async () => {
    const api = await load();
    const found = await settle(api.identifyFromModel('aw-15v', 'en'));
    expect(found).toMatchObject({ found: true, appliance: { brand: 'AquaWarm', model: 'AW-15V', type: 'geyser' } });

    const res = await settle(api.diagnose(found.sessionId, { symptoms: 'I get an electric shock and there is a burning smell', language: 'en' }));
    expect(res.safety?.decision).toBe('block');
    expect(res.fixSteps).toEqual([]);
    expect(res.safety?.riskScore).toBeGreaterThan(60);
    expect(res.reportAvailable).toBe(true);

    const report = await settle(api.getReport(found.sessionId));
    expect(report.decision).toBe('block');
    expect(report.shareText).toContain('Jugaad Fixer');
    expect(report.cost?.maxInr).toBeGreaterThan(report.cost!.minInr);
  });

  it('safe: a clear mixer leak -> allow with steps, and no report', async () => {
    const api = await load();
    const found = await settle(api.identifyFromModel('JM-500', 'en'));
    const res = await settle(api.diagnose(found.sessionId, { symptoms: 'The jar leaks water from the base, the rubber ring looks old.', language: 'en' }));
    expect(res.safety?.decision).toBe('allow');
    expect(res.fixSteps?.length).toBeGreaterThan(0);
    await expect(settle(api.getReport(found.sessionId))).rejects.toMatchObject({ code: 'REPORT_NOT_AVAILABLE' });
  });

  it('unsure: vague text -> need_more_info with questions; adding details then gives an answer', async () => {
    const api = await load();
    const found = await settle(api.identifyFromModel('JM-500', 'en'));
    const first = await settle(api.diagnose(found.sessionId, { symptoms: 'not working', language: 'en' }));
    expect(first.safety?.decision).toBe('need_more_info');
    expect(first.followUpQuestions?.length).toBeGreaterThan(0);

    const second = await settle(api.diagnose(found.sessionId, { symptoms: 'not working. The jar leaks at the base where the blade screws in.', language: 'en' }));
    expect(second.safety?.decision).toBe('allow'); // the old result was cleared, the new one is fresh
  });

  it('unknown model -> found=false (the UI then shows the manual entry screen)', async () => {
    const api = await load();
    const r = await settle(api.identifyFromModel('ZZZ-999', 'en'));
    expect(r.found).toBe(false);
    expect(r.message).toBeTruthy();
  });

  it('restoring a session after refresh returns the diagnosed result', async () => {
    const api = await load();
    const found = await settle(api.identifyFromModel('AW-15V', 'hi'));
    await settle(api.diagnose(found.sessionId, { symptoms: 'sparks near the switch', language: 'hi' }));
    const restored = await settle(api.getSession(found.sessionId));
    expect(restored).toMatchObject({ status: 'diagnosed', symptoms: 'sparks near the switch', language: 'hi' });
    expect(restored.safety?.decision).toBe('block');
  });

  it('an unknown session maps to SESSION_NOT_FOUND', async () => {
    const api = await load();
    await expect(settle(api.getSession('nope'))).rejects.toMatchObject({ code: 'SESSION_NOT_FOUND' });
  });

  it('cancelling stops the polling', async () => {
    const api = await load();
    const found = await settle(api.identifyFromModel('AW-15V', 'en'));
    const ctl = new AbortController();
    const p = api.diagnose(found.sessionId, { symptoms: 'sparks near the switch', language: 'en' }, { signal: ctl.signal });
    const outcome = p.then(() => 'finished', (e) => e.code);
    await vi.advanceTimersByTimeAsync(600);
    ctl.abort();
    await vi.advanceTimersByTimeAsync(3000);
    expect(await outcome).toBe('ABORTED');
  });
});
