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
    <div className="loading" role="status" aria-live="polite">
      <div className="spinner" aria-hidden="true" />
      <p>{text}</p>
    </div>
  );
}
