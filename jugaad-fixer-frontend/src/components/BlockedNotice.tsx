import { Link } from 'react-router-dom';
import { useT } from '../i18n';

interface Props {
  reason: string;
  sessionId: string;
  reportAvailable?: boolean;
}

/** The most important screen: a clear, unmissable "do not do this yourself". */
export default function BlockedNotice({ reason, sessionId, reportAvailable = true }: Props) {
  const { t } = useT();
  return (
    <section className="verdict verdict-block" role="alert">
      <svg className="verdict-mark" width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3 2.5 20h19L12 3z" />
        <path d="M12 10v4.5M12 17.5v.01" />
      </svg>
      <h1>{t('result.blockTitle')}</h1>
      <p className="verdict-lead">{t('result.blockIntro')}</p>
      <p className="verdict-reason">{reason}</p>
      <p className="verdict-next">{t('result.blockNext')}</p>
      {reportAvailable && (
        <Link className="btn btn-block" to={`/report/${encodeURIComponent(sessionId)}`}>
          {t('result.reportCta')}
        </Link>
      )}
    </section>
  );
}
