// Wire format (backend, snake_case, 0-1 scores) -> UI shapes (camelCase, 0-100). Pure functions, unit-tested.
/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Appliance, Decision, DiagnoseResponse, IdentifyResponse, Report, Session, SessionStatus } from '../types';

/** 0-1 float -> 0-100 integer, clamped. */
export function pct(x: unknown): number {
  const n = Number(x);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n * 100)));
}

/** Backend says `needs_info`; the UI says `need_more_info`. Anything unrecognised is shown as BLOCK: fail closed. */
export function toDecision(d: unknown): Decision {
  if (d === 'allow') return 'allow';
  if (d === 'needs_info' || d === 'need_more_info') return 'need_more_info';
  return 'block';
}

export function toAppliance(a: any): Appliance {
  return {
    type: String(a?.type ?? ''),
    brand: String(a?.brand ?? ''),
    model: String(a?.model ?? ''),
    specs: a?.specs ?? {},
    manual: a?.manual,
  };
}

export function toIdentify(raw: any): IdentifyResponse {
  return {
    found: !!raw?.found && !!raw?.appliance,
    sessionId: String(raw?.session_id ?? ''),
    appliance: raw?.appliance ? toAppliance(raw.appliance) : undefined,
    message: raw?.message,
    candidates: raw?.candidates,
  };
}

/** The `result` block of a diagnosed session -> the fields the result screen reads. */
export function toResult(r: any): Omit<DiagnoseResponse, 'sessionId'> {
  const decision = toDecision(r?.decision);
  return {
    diagnosis: { fault: String(r?.likely_fault ?? ''), confidence: pct(r?.confidence_score) },
    safety: {
      decision,
      riskScore: pct(r?.risk_score),
      // The reason shown under the verdict: why it is blocked, otherwise the plain-language summary.
      reason: String((decision === 'block' ? r?.block_reason : r?.summary) ?? ''),
    },
    // A blocked answer never carries steps, whatever the wire says.
    fixSteps: decision === 'allow' ? (r?.fix_steps ?? []) : [],
    followUpQuestions: r?.questions ?? [],
    spareParts: r?.spare_parts ?? [],
    repairVsReplace: r?.repair_vs_replace ?? undefined,
    repairVsReplaceNote: r?.repair_vs_replace_note || undefined,
    reportAvailable: !!r?.report_available || decision === 'block',
  };
}

export function toSession(raw: any): Session {
  const status = (raw?.status ?? 'identified') as SessionStatus;
  return {
    sessionId: String(raw?.session_id ?? ''),
    status,
    appliance: raw?.appliance ? toAppliance(raw.appliance) : undefined,
    symptoms: raw?.symptoms || undefined,
    language: raw?.language,
    error: raw?.error,
    ...(status === 'diagnosed' && raw?.result ? toResult(raw.result) : {}),
  };
}

export function toReport(raw: any): Report {
  const reasons: string[] = raw?.why_escalated ?? [];
  const cost = raw?.cost_estimate;
  return {
    sessionId: String(raw?.session_id ?? ''),
    appliance: toAppliance(raw?.appliance),
    reportedSymptoms: String(raw?.customer_description ?? ''),
    likelyFault: String(raw?.likely_fault ?? ''),
    confidence: pct(raw?.confidence_score),
    riskScore: pct(raw?.risk_score),
    decision: toDecision(raw?.decision),
    escalationReason: reasons.join(' '),
    reasons,
    observations: raw?.observations_from_photo ?? [],
    spareParts: raw?.spare_parts ?? [],
    repairVsReplace: raw?.repair_vs_replace ?? undefined,
    repairVsReplaceNote: raw?.repair_vs_replace_note || undefined,
    imageUrls: raw?.image_urls ?? [],
    shareText: String(raw?.share_text ?? ''),
    cost: cost ? { minInr: Number(cost.min_inr), maxInr: Number(cost.max_inr), note: String(cost.note ?? '') } : undefined,
    generatedAt: String(raw?.generated_at ?? ''),
  };
}
