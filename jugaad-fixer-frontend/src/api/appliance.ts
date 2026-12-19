import { request } from './client';
import { toIdentify } from './adapters';
import type { ImagePayload, IdentifyResponse, Language } from '../types';

/** POST /identify with the sticker photo (and optional QR text): the backend reads it with Amazon Textract. */
export async function identifyFromSticker(photo: ImagePayload, language: Language, qrText?: string | null): Promise<IdentifyResponse> {
  const raw = await request<unknown>('/identify', {
    method: 'POST',
    body: { ...photo, language, ...(qrText ? { qr_text: qrText } : {}) },
    timeoutMs: 25_000,
  });
  return toIdentify(raw);
}

/** Fallback when OCR fails: the user types the model number or picks any appliance type. */
export async function identifyFromModel(
  modelNumber: string,
  language: Language,
  custom?: { applianceType?: string; brand?: string },
): Promise<IdentifyResponse> {
  const raw = await request<unknown>('/identify', {
    method: 'POST',
    body: {
      ...(modelNumber.trim() ? { model_number: modelNumber.trim() } : {}),
      ...(custom?.applianceType ? { appliance_type: custom.applianceType } : {}),
      ...(custom?.brand?.trim() ? { brand: custom.brand.trim() } : {}),
      language,
    },
  });
  return toIdentify(raw);
}
