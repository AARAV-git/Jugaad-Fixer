const MAX_SIDE = 1280;
const QUALITY = 0.82;

/** Shrink a phone photo (often 4-12 MB) to roughly 200-400 KB JPEG before upload. */
export async function compressImage(file: File): Promise<{ blob: Blob; contentType: string }> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const w = Math.round(bitmap.width * scale);
    const h = Math.round(bitmap.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no canvas');
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close?.();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', QUALITY));
    if (!blob) throw new Error('encode failed');
    return { blob, contentType: 'image/jpeg' };
  } catch {
    // Browser could not decode it (e.g. HEIC on desktop): send the original as-is.
    return { blob: file, contentType: file.type || 'image/jpeg' };
  }
}

const MAX_UPLOAD_BYTES = 3_400_000; // the backend accepts up to 3.5 MB per photo

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error('read failed'));
    reader.onload = () => {
      const url = String(reader.result);
      resolve(url.slice(url.indexOf(',') + 1)); // strip the "data:...;base64," prefix
    };
    reader.readAsDataURL(blob);
  });
}

/** Shrink a photo and turn it into the JSON-ready payload the backend expects. */
export async function preparePhoto(file: File): Promise<{ image_base64: string; content_type: string }> {
  const { blob, contentType } = await compressImage(file);
  if (blob.size > MAX_UPLOAD_BYTES) {
    const { ApiError } = await import('../api/client');
    throw new ApiError(413, 'IMAGE_TOO_LARGE', 'That photo is too large. Try a smaller one.');
  }
  return { image_base64: await blobToBase64(blob), content_type: contentType };
}
