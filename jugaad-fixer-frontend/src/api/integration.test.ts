// Contract check: the frontend's real client code against a REAL backend (not the mock).
//   INTEGRATION_API_URL=https://xxxx.execute-api.us-east-1.amazonaws.com/prod npm run test:integration
// Skipped when the variable is not set. CI runs it against the freshly deployed API before releasing the site.
// Only the safety-critical block scenario is used, because it does not depend on Bedrock being reachable
// (hard rules and fail-closed both block it), so this checks wiring and wire format, not model quality.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const API = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.INTEGRATION_API_URL;
const TINY_JPEG = '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

describe.skipIf(!API)('frontend client against the real API', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('VITE_USE_MOCK', 'false');
    vi.stubEnv('VITE_API_BASE_URL', API ?? '');
  });
  afterEach(() => vi.unstubAllEnvs());

  async function load() {
    const [a, d, r, s] = await Promise.all([import('./appliance'), import('./diagnose'), import('./report'), import('./session')]);
    return { ...a, ...d, ...r, ...s };
  }

  it('identify -> diagnose (202 + polling) -> blocked -> report, with a photo', async () => {
    const api = await load();
    const found = await api.identifyFromModel('AW-15V', 'en');
    expect(found.found).toBe(true);
    expect(found.appliance?.type).toBe('geyser');

    const res = await api.diagnose(found.sessionId, {
      symptoms: 'I get an electric shock when I touch the geyser and there is a burning smell near the switch.',
      language: 'en',
      faultImage: { image_base64: TINY_JPEG, content_type: 'image/jpeg' },
    });
    expect(res.safety?.decision).toBe('block');
    expect(res.fixSteps).toEqual([]);
    expect(res.safety?.reason.length).toBeGreaterThan(10);
    expect(res.reportAvailable).toBe(true);

    const restored = await api.getSession(found.sessionId);
    expect(restored.status).toBe('diagnosed');
    expect(restored.safety?.decision).toBe('block');

    const report = await api.getReport(found.sessionId);
    expect(report.decision).toBe('block');
    expect(report.shareText).toContain('Jugaad Fixer');
    expect(report.riskScore).toBeGreaterThanOrEqual(40);
  }, 180_000);

  it('unknown model is found=false; unknown session is SESSION_NOT_FOUND', async () => {
    const api = await load();
    expect((await api.identifyFromModel('NOPE-0000', 'en')).found).toBe(false);
    await expect(api.getSession('does-not-exist')).rejects.toMatchObject({ code: 'SESSION_NOT_FOUND' });
  }, 30_000);
});
