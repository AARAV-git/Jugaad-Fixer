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
        {!preview && (
          <>
            <span className="viewfinder-corner vf-tl" aria-hidden="true" />
            <span className="viewfinder-corner vf-tr" aria-hidden="true" />
            <span className="viewfinder-corner vf-bl" aria-hidden="true" />
            <span className="viewfinder-corner vf-br" aria-hidden="true" />
          </>
        )}
        {preview ? (
          <>
            {isVideo ? (
              <video src={preview} controls muted playsInline />
            ) : (
              <img src={preview} alt="" />
            )}
            <button
              type="button"
              className="camera-clear"
              aria-label="Remove photo"
              disabled={disabled}
              onClick={() => onChange(null)}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          </>
        ) : (
          <div className="camera-empty">
            <span className="camera-icon-ring" aria-hidden="true">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
                <circle cx="12" cy="13" r="3.4" />
              </svg>
            </span>
            <strong>{t('photo.empty')}</strong>
            <span>{acceptVideo ? 'JPG, PNG, WebP or short video' : 'JPG, PNG or WebP · Max 3.5 MB'}</span>
          </div>
        )}
      </div>

      <div className="camera-actions">
        <button type="button" className="btn btn-primary" disabled={disabled} onClick={() => cameraRef.current?.click()}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
            <circle cx="12" cy="13" r="3" />
          </svg>
          {file ? t('common.retake') : t('photo.take')}
        </button>
        <button type="button" className="btn btn-quiet" disabled={disabled} onClick={() => galleryRef.current?.click()}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="4" width="18" height="16" rx="2.5" />
            <circle cx="8.5" cy="9.5" r="1.5" />
            <path d="M21 15l-5-5L5 20" />
          </svg>
          {t('photo.gallery')}
        </button>
      </div>

      <input ref={cameraRef} type="file" accept={acceptVideo ? 'image/*,video/*' : 'image/*'} capture="environment" hidden onChange={pick} />
      <input ref={galleryRef} type="file" accept={acceptVideo ? 'image/*,video/*' : 'image/*'} hidden onChange={pick} />
    </div>
  );
}
