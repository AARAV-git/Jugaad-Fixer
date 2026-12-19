import { preparePhoto } from './image';
import type { ImagePayload } from '../types';

/** Reads a QR / barcode from an image file when the browser supports BarcodeDetector. */
export async function scanQrFromFile(file: File): Promise<string | null> {
  const Detector = (window as unknown as {
    BarcodeDetector?: new (opts: { formats: string[] }) => { detect: (src: ImageBitmap) => Promise<{ rawValue?: string }[]> };
  }).BarcodeDetector;
  if (!Detector) return null;
  try {
    const bitmap = await createImageBitmap(file);
    const detector = new Detector({ formats: ['qr_code', 'code_128', 'code_39', 'ean_13'] });
    const hits = await detector.detect(bitmap);
    bitmap.close?.();
    const val = hits[0]?.rawValue?.trim();
    return val || null;
  } catch {
    return null;
  }
}

/** Extracts up to 3 compressed JPEG frames from a short video clip for Bedrock Vision. */
export async function extractVideoFrames(file: File, maxFrames = 3): Promise<ImagePayload[]> {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'metadata';
  video.src = url;
  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('video load failed'));
    });
    const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
    const times = Array.from({ length: maxFrames }, (_, i) => (dur * (i + 1)) / (maxFrames + 1));
    const canvas = document.createElement('canvas');
    const frames: ImagePayload[] = [];
    for (const t of times) {
      video.currentTime = t;
      await new Promise<void>((resolve) => {
        video.onseeked = () => resolve();
      });
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.82));
      if (blob) {
        frames.push(await preparePhoto(new File([blob], 'frame.jpg', { type: 'image/jpeg' })));
      }
    }
    return frames;
  } finally {
    URL.revokeObjectURL(url);
  }
}
