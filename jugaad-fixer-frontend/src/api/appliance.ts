import { request } from './client';
import { toIdentify } from './adapters';
import type { ImagePayload, IdentifyResponse, Language } from '../types';

/** POST /identify with the sticker photo: the backend reads it with Amazon Textract. */
export async function identifyFromSticker(photo: ImagePayload, language: Language): Promise<IdentifyResponse> {
  const raw = await request<unknown>('/identify', { method: 'POST', body: { ...photo, language }, timeoutMs: 25_000 });
  return toIdentify(raw);
}

/** Fallback when OCR fails: the user types the model number. */
export async function identifyFromModel(modelNumber: string, language: Language): Promise<IdentifyResponse> {
  const raw = await request<unknown>('/identify', { method: 'POST', body: { model_number: modelNumber.trim(), language } });
  return toIdentify(raw);
}
