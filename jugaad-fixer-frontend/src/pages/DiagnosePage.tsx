import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import CameraCapture from '../components/CameraCapture';
import SymptomInput from '../components/SymptomInput';
import LanguageSelector from '../components/LanguageSelector';
import LoadingState from '../components/LoadingState';
import ErrorBox from '../components/ErrorBox';
import { diagnose } from '../api/diagnose';
import { usePhoto } from '../hooks/usePhoto';
import { ApiError } from '../api/client';
import { useSession } from '../hooks/useSession';
import { useT } from '../i18n';
import { extractVideoFrames } from '../utils/media';

export default function DiagnosePage() {
  const { t } = useT();
  const navigate = useNavigate();
  const { session, sessionId, appliance, language, restoring, patchSession } = useSession();
  const { prepare } = usePhoto();
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []); // leaving the page stops the polling

  const [photo, setPhoto] = useState<File | null>(null);
  const [symptoms, setSymptoms] = useState('');
  const [phase, setPhase] = useState<'form' | 'uploading' | 'analyzing'>('form');
  const [error, setError] = useState<unknown>(null);
  const [invalid, setInvalid] = useState(false);

  const returning = !!session?.symptoms;
  useEffect(() => {
    if (session?.symptoms) setSymptoms(session.symptoms.trimEnd() + '\n');
    // only prefill when the page first gets its session
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  if (restoring) return <div className="page"><LoadingState /></div>;
  if (!sessionId) return <Navigate to="/identify" replace />;

  const submit = async () => {
    if (symptoms.trim().length < 3) { setInvalid(true); return; }
    setInvalid(false);
    setError(null);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      let faultImages;
      if (photo) {
        setPhase('uploading');
        faultImages = photo.type.startsWith('video/')
          ? await extractVideoFrames(photo, 3)
          : [await prepare(photo)];
      }
      setPhase('analyzing');
      const res = await diagnose(sessionId, { faultImages, symptoms: symptoms.trim(), language }, { signal: controller.signal });
      patchSession({
        symptoms: symptoms.trim(),
        language,
        diagnosis: res.diagnosis,
        safety: res.safety,
        fixSteps: res.fixSteps ?? [],
        followUpQuestions: res.followUpQuestions ?? [],
        spareParts: res.spareParts ?? [],
        repairVsReplace: res.repairVsReplace,
        repairVsReplaceNote: res.repairVsReplaceNote,
        reportAvailable: res.reportAvailable,
      });
      navigate('/result');
    } catch (e) {
      if (e instanceof ApiError && e.code === 'ABORTED') return;
      setError(e);
      setPhase('form');
    }
  };

  if (phase === 'uploading') return <div className="page"><LoadingState message={t('loading.uploading')} /></div>;
  if (phase === 'analyzing') return <div className="page"><LoadingState rotate /></div>;

  return (
    <div className="page">
      <div className="page-head">
        {appliance && (
          <p className="chip">
            <span className="chip-dot" aria-hidden="true" />
            {appliance.brand} {appliance.model}
          </p>
        )}
        <h1>{t('diagnose.title')}</h1>
        {returning && <p className="muted small">{t('diagnose.addDetails')}</p>}
      </div>

      <section className="card">
        <div className="field">
          <span className="label">{t('diagnose.photoLabel')}</span>
          <p className="muted small">{t('diagnose.photoHint')}</p>
        </div>
        <CameraCapture file={photo} onChange={setPhoto} acceptVideo />
      </section>

      <section className="card">
        <SymptomInput value={symptoms} onChange={(v) => { setSymptoms(v); setInvalid(false); }} invalid={invalid} />
      </section>

      <section className="card card-tight">
        <div className="field">
          <span className="label">{t('diagnose.languageLabel')}</span>
          <LanguageSelector />
        </div>
      </section>

      {!!error && <ErrorBox error={error} onRetry={submit} />}

      <button className="btn btn-primary btn-wide btn-lg" onClick={submit}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 2l7 3.5v6c0 5-3.2 9.1-7 10.5-3.8-1.4-7-5.5-7-10.5v-6L12 2z" />
          <path d="M9 12l2 2 4-4" />
        </svg>
        {t('diagnose.cta')}
      </button>
    </div>
  );
}
