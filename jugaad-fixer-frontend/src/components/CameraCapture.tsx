import { useEffect, useRef, useState } from 'react';
import { useT } from '../i18n';

interface Props {
  file: File | null;
  onChange: (file: File | null) => void;
  disabled?: boolean;
  acceptVideo?: boolean;
}

/** Opens the phone camera (rear) or the gallery and hands back the chosen photo (or short video). */
export default function CameraCapture({ file, onChange, disabled, acceptVideo }: Props) {
  const { t } = useT();
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const isVideo = !!file?.type.startsWith('video/');

  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) onChange(f);
    e.target.value = ''; // allow choosing the same photo again
  };

  return (
    <div className="camera">
      <div className={`camera-frame${preview ? ' has-photo' : ''}`}>
        {preview ? (
          isVideo ? <video src={preview} controls muted playsInline style={{ width: '100%', height: '100%', objectFit: 'contain' }} /> : <img src={preview} alt="" />
        ) : (
          <div className="camera-empty">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
              <circle cx="12" cy="13" r="3.5" />
            </svg>
            <span>{t('photo.empty')}</span>
          </div>
        )}
      </div>

      <div className="camera-actions">
        <button type="button" className="btn btn-primary" disabled={disabled} onClick={() => cameraRef.current?.click()}>
          {file ? t('common.retake') : t('photo.take')}
        </button>
        <button type="button" className="btn btn-quiet" disabled={disabled} onClick={() => galleryRef.current?.click()}>
          {t('photo.gallery')}
        </button>
      </div>

      <input ref={cameraRef} type="file" accept={acceptVideo ? 'image/*,video/*' : 'image/*'} capture="environment" hidden onChange={pick} />
      <input ref={galleryRef} type="file" accept={acceptVideo ? 'image/*,video/*' : 'image/*'} hidden onChange={pick} />
    </div>
  );
}
