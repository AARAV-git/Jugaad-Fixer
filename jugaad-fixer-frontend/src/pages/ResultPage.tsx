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
          <div className="verdict-top">
            <span className="verdict-icon" aria-hidden="true">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2l7 3.5v6c0 5-3.2 9.1-7 10.5-3.8-1.4-7-5.5-7-10.5v-6L12 2z" />
                <path d="M8.5 12.5l2.5 2.5 4.8-5" />
              </svg>
            </span>
            <div>
              <span className="verdict-eyebrow">{t('decision.allow')}</span>
              <h1>{t('result.allowTitle')}</h1>
            </div>
          </div>
          {safety.reason && <p className="verdict-reason">{safety.reason}</p>}
        </section>
      )}

      {safety.decision === 'need_more_info' && (
        <section className="verdict verdict-more">
          <div className="verdict-top">
            <span className="verdict-icon" aria-hidden="true">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="9.5" />
                <path d="M9.5 9.5a2.6 2.6 0 1 1 3.6 2.4c-.7.4-1.1.9-1.1 1.7M12 17v.01" />
              </svg>
            </span>
            <div>
              <span className="verdict-eyebrow">{t('decision.need_more_info')}</span>
              <h1>{t('result.moreTitle')}</h1>
            </div>
          </div>
          {safety.reason && <p className="verdict-reason">{safety.reason}</p>}
        </section>
      )}

      <section className="card">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
          <span className="section-label">{t('result.fault')}</span>
          <h2 className="fault">{diagnosis.fault}</h2>
        </div>
        <div className="meters">
          <ScoreMeter kind="confidence" label={t('result.confidence')} value={diagnosis.confidence} />
          <ScoreMeter kind="risk" label={t('result.risk')} value={safety.riskScore} />
        </div>
        {!!session?.spareParts?.length && (
          <div className="report-section">
            <span className="section-label">{t('result.spareParts')}</span>
            <div className="part-chips">
              {session.spareParts.map((p, i) => <span className="part-chip" key={i}>{p}</span>)}
            </div>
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
          <h2>{t('result.moreIntro')}</h2>
          <ul className="questions">
            {(session?.followUpQuestions ?? []).map((q, i) => <li key={i}>{q}</li>)}
          </ul>
          <button className="btn btn-primary btn-wide btn-lg" onClick={() => navigate('/diagnose')}>
            {t('result.moreCta')}
          </button>
        </section>
      )}

      <div className="actions">
        {canSpeak() && (
          <button type="button" className={`btn ${speaking ? 'btn-primary' : 'btn-quiet'}`} onClick={toggleSpeak}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              <path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a9.5 9.5 0 0 1 0 14" />
            </svg>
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
