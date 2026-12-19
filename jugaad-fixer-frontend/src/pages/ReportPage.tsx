import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import ReportView from '../components/ReportView';
import LoadingState from '../components/LoadingState';
import ErrorBox from '../components/ErrorBox';
import { getReport } from '../api/report';
import { useSession } from '../hooks/useSession';
import { useT } from '../i18n';
import type { Report } from '../types';

export default function ReportPage() {
  const { t } = useT();
  const params = useParams<{ sessionId: string }>();
  const { sessionId: current } = useSession();
  const id = params.sessionId ?? current;

  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(() => {
    if (!id) return;
    setError(null);
    setReport(null);
    getReport(id).then(setReport).catch(setError);
  }, [id]);

  useEffect(load, [load]);

  return (
    <div className="page">
      <h1>{t('report.title')}</h1>
      {!id && <p className="muted">{t('error.SESSION_NOT_FOUND')}</p>}
      {!!error && <ErrorBox error={error} onRetry={load} />}
      {id && !report && !error && <LoadingState />}
      {report && <ReportView report={report} />}
      <Link className="link" to="/">{t('common.startOver')}</Link>
    </div>
  );
}
