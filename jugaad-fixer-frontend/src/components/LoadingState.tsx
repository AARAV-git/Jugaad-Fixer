import { useEffect, useState } from 'react';
import { useT } from '../i18n';

interface Props {
  /** Overrides the rotating AI-progress messages with one fixed message. */
  message?: string;
  rotate?: boolean;
}

export default function LoadingState({ message, rotate = false }: Props) {
  const { t } = useT();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!rotate) return;
    const id = setInterval(() => setI((n) => Math.min(n + 1, 3)), 4500);
    return () => clearInterval(id);
  }, [rotate]);

  const text = message ?? (rotate ? t(`loading.step${i + 1}`) : t('common.loading'));
  return (
    <div className="loading-card" role="status" aria-live="polite">
      <div className="spinner-wrap" aria-hidden="true">
        <div className="spinner" />
        <span className="spinner-core">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2l7 3.5v6c0 5-3.2 9.1-7 10.5-3.8-1.4-7-5.5-7-10.5v-6L12 2z" />
          </svg>
        </span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', alignItems: 'center' }}>
        <p className="loading-title">{text}</p>
        {rotate && <p className="muted small">Running vision, diagnosis &amp; safety checks</p>}
      </div>
      {rotate && (
        <div className="loading-dots" aria-hidden="true">
          {[0, 1, 2, 3].map((idx) => (
            <span key={idx} className={idx <= i ? 'on' : ''} />
          ))}
        </div>
      )}
    </div>
  );
}
