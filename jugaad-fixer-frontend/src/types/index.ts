// UI-side data shapes. The backend speaks snake_case with 0-1 scores; src/api/adapters.ts converts
// everything to these camelCase, 0-100 shapes so pages and components never see the wire format.

export type Language = 'en' | 'hi' | 'mr';
export type Decision = 'allow' | 'block' | 'need_more_info';

export interface Appliance {
  type: string;
  brand: string;
  model: string;
  specs?: Record<string, unknown>;
  manual?: string;
}

/** A photo ready to send: base64 (no data: prefix) + MIME type. */
export interface ImagePayload {
  image_base64: string;
  content_type: string;
}

// POST /identify
export interface IdentifyResponse {
  found: boolean;
  sessionId: string;
  appliance?: Appliance;
  message?: string;
  candidates?: string[];
}

// POST /diagnose (202) then GET /sessions/{id}
export interface DiagnoseRequest {
  faultImage?: ImagePayload;
  faultImages?: ImagePayload[];
  symptoms: string;
  language: Language;
}
export interface Diagnosis {
  fault: string;
  confidence: number; // 0-100
}
export interface Safety {
  riskScore: number; // 0-100
  decision: Decision;
  reason: string;
}
export interface DiagnoseResponse {
  sessionId: string;
  diagnosis?: Diagnosis;
  safety?: Safety;
  fixSteps?: string[];
  followUpQuestions?: string[];
  spareParts?: string[];
  repairVsReplace?: 'repair' | 'replace' | 'inspect';
  repairVsReplaceNote?: string;
  reportAvailable?: boolean;
}

export type SessionStatus = 'identified' | 'processing' | 'diagnosed' | 'failed';

// GET /sessions/{id}
export interface Session extends DiagnoseResponse {
  status?: SessionStatus;
  appliance?: Appliance;
  symptoms?: string;
  language?: Language;
  error?: string;
}

// GET /report/{id}
export interface CostEstimate {
  minInr: number;
  maxInr: number;
  note: string;
}
export interface Report {
  sessionId: string;
  appliance: Appliance;
  reportedSymptoms: string;
  likelyFault: string;
  confidence: number; // 0-100
  riskScore: number; // 0-100
  decision: Decision;
  escalationReason: string;
  reasons: string[];
  observations: string[];
  spareParts?: string[];
  repairVsReplace?: 'repair' | 'replace' | 'inspect';
  repairVsReplaceNote?: string;
  imageUrls: string[];
  shareText: string;
  cost?: CostEstimate;
  generatedAt: string;
}
