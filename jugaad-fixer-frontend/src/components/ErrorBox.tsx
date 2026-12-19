import { useT } from '../i18n';

interface Props {
  error: unknown;
  onRetry?: () => void;
}

export default function ErrorBox({ error, onRetry }: Props) {
  const { t, errorText } = useT();
  return (
    <div className="error-box" role="alert">
      <strong>{t('error.title')}</strong>
      <p>{errorText(error)}</p>
      {onRetry && (
        <button type="button" className="btn btn-quiet" onClick={onRetry}>
          {t('common.tryAgain')}
        </button>
      )}
    </div>
  );
}
