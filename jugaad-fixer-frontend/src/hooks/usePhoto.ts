import { useCallback, useState } from 'react';
import { preparePhoto } from '../utils/image';
import type { ImagePayload } from '../types';

/** Compress a chosen photo and turn it into the base64 payload sent to the API. */
export function usePhoto() {
  const [busy, setBusy] = useState(false);
  const prepare = useCallback(async (file: File): Promise<ImagePayload> => {
    setBusy(true);
    try {
      return await preparePhoto(file);
    } finally {
      setBusy(false);
    }
  }, []);
  return { prepare, busy };
}
