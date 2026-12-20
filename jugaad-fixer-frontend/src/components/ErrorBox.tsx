import { useT } from '../i18n';

interface Props {
  error: unknown;
  onRetry?: () => void;
}

export default function ErrorBox({ error, onRetry }: Props) {
  const { t, errorText } = useT();
  return (
    <div className="error-box" role="alert">
      <svg className="error-box-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" />
        <path d="M12 8v4.5M12 16v.01" />
      </svg>
      <div className="error-box-body">
        <strong>{t('error.title')}</strong>
        <p>{errorText(error)}</p>
        {onRetry && (
          <button type="button" className="btn btn-quiet" onClick={onRetry}>
            {t('common.tryAgain')}
          </button>
        )}
      </div>
    </div>
  );
}
