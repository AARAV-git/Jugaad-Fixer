import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import ScoreMeter from '../components/ScoreMeter';
import FixSteps from '../components/FixSteps';
import BlockedNotice from '../components/BlockedNotice';
import LoadingState from '../components/LoadingState';
import { useSession } from '../hooks/useSession';
import { useT } from '../i18n';
import { canSpeak, speakText, stopSpeaking } from '../utils/voice';

export default function ResultPage() {
  const { t, language } = useT();
  const navigate = useNavigate();
  const { session, sessionId, diagnosis, safety, restoring } = useSession();
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => () => stopSpeaking(), []);

  if (restoring) return <div className="page"><LoadingState /></div>;
  if (!sessionId) return <Navigate to="/identify" replace />;
  if (!safety || !diagnosis) return <Navigate to="/diagnose" replace />;

  const reportAvailable = session?.reportAvailable !== false;
  const reportLink = `/report/${encodeURIComponent(sessionId)}`;

  const toggleSpeak = () => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const title =
      safety.decision === 'block'
        ? t('result.blockTitle')
        : safety.decision === 'allow'
          ? t('result.allowTitle')
          : t('result.moreTitle');
    const extras =
      safety.decision === 'allow'
        ? (session?.fixSteps ?? [])
        : safety.decision === 'need_more_info'
          ? (session?.followUpQuestions ?? [])
          : [];
    const full = [title, safety.reason, `${t('result.fault')}: ${diagnosis.fault}`, ...extras].filter(Boolean).join('. ');
    setSpeaking(true);
    speakText(full, language, () => setSpeaking(false));
  };

  return (
    <div className="page">
      {safety.decision === 'block' && (
        <BlockedNotice reason={safety.reason} sessionId={sessionId} reportAvailable={reportAvailable} />
      )}

      {safety.decision === 'allow' && (
        <section className="verdict verdict-allow">
          <svg className="verdict-mark" width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9.5" /><path d="M7.5 12.5l3 3 6-6.5" />
          </svg>
          <h1>{t('result.allowTitle')}</h1>
          <p className="verdict-reason">{safety.reason}</p>
        </section>
      )}

      {safety.decision === 'need_more_info' && (
        <section className="verdict verdict-more">
          <svg className="verdict-mark" width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9.5" /><path d="M9.5 9.5a2.6 2.6 0 1 1 3.6 2.4c-.7.4-1.1.9-1.1 1.7M12 17v.01" />
          </svg>
          <h1>{t('result.moreTitle')}</h1>
          {safety.reason && <p className="verdict-reason">{safety.reason}</p>}
        </section>
      )}

      <section className="card">
        <p className="muted small">{t('result.fault')}</p>
        <h2 className="fault">{diagnosis.fault}</h2>
        <div className="meters">
          <ScoreMeter kind="confidence" label={t('result.confidence')} value={diagnosis.confidence} />
          <ScoreMeter kind="risk" label={t('result.risk')} value={safety.riskScore} />
        </div>
        {!!session?.spareParts?.length && (
          <div className="report-extra">
            <p className="muted small">{t('result.spareParts')}</p>
            <ul className="questions">{session.spareParts.map((p, i) => <li key={i}>{p}</li>)}</ul>
          </div>
        )}
        {session?.repairVsReplaceNote && (
          <p className="note">
            <strong>{t(`rvr.${session.repairVsReplace ?? 'inspect'}`)}:</strong> {session.repairVsReplaceNote}
          </p>
        )}
      </section>

      {safety.decision === 'allow' && !!session?.fixSteps?.length && <FixSteps steps={session.fixSteps} />}

      {safety.decision === 'need_more_info' && (
        <section className="card">
          <p>{t('result.moreIntro')}</p>
          <ul className="questions">
            {(session?.followUpQuestions ?? []).map((q, i) => <li key={i}>{q}</li>)}
          </ul>
          <button className="btn btn-primary btn-wide" onClick={() => navigate('/diagnose')}>
            {t('result.moreCta')}
          </button>
        </section>
      )}

      <div className="actions">
        {canSpeak() && (
          <button type="button" className="btn btn-quiet" onClick={toggleSpeak}>
            {speaking ? t('voice.stop') : t('voice.listen')}
          </button>
        )}
        {safety.decision !== 'block' && reportAvailable && (
          <Link className="btn btn-quiet" to={reportLink}>{t('result.reportCta')}</Link>
        )}
        <Link className="btn btn-quiet" to="/">{t('common.startOver')}</Link>
      </div>
    </div>
  );
}
