import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import CameraCapture from '../components/CameraCapture';
import ApplianceCard from '../components/ApplianceCard';
import LoadingState from '../components/LoadingState';
import ErrorBox from '../components/ErrorBox';
import { identifyFromModel, identifyFromSticker } from '../api/appliance';
import { ApiError } from '../api/client';
import { usePhoto } from '../hooks/usePhoto';
import { useSession } from '../hooks/useSession';
import { useT } from '../i18n';
import { scanQrFromFile } from '../utils/media';
import type { IdentifyResponse } from '../types';

const APPLIANCE_TYPES = [
  'geyser', 'mixer', 'fan', 'refrigerator', 'washing_machine', 'ac', 'microwave', 'iron',
  'headphones', 'speaker', 'tv', 'laptop', 'other',
];

export default function IdentifyPage() {
  const { t } = useT();
  const navigate = useNavigate();
  const { language, setSession } = useSession();
  const { prepare } = usePhoto();

  const [photo, setPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [found, setFound] = useState<IdentifyResponse | null>(null);
  const [manual, setManual] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [model, setModel] = useState('');
  const [applianceType, setApplianceType] = useState('');
  const [brand, setBrand] = useState('');

  const handle = (res: IdentifyResponse) => {
    if (res.found && res.appliance) {
      setFound(res);
      setNotFound(false);
    } else {
      if (res.candidates?.length && !model.trim()) setModel(res.candidates[0]);
      setNotFound(true);
      setManual(true);
    }
  };

  const run = async (fn: () => Promise<IdentifyResponse>) => {
    setBusy(true);
    setError(null);
    try {
      handle(await fn());
    } catch (e) {
      if (e instanceof ApiError && e.code === 'APPLIANCE_NOT_FOUND') {
        setNotFound(true);
        setManual(true);
      } else {
        setError(e);
      }
    } finally {
      setBusy(false);
    }
  };

  const identifyPhoto = () => {
    if (!photo) return;
    run(async () => {
      const [prepared, qr] = await Promise.all([prepare(photo), scanQrFromFile(photo)]);
      return identifyFromSticker(prepared, language, qr);
    });
  };

  const identifyManual = () => {
    if (!model.trim() && !applianceType) return;
    run(() => identifyFromModel(model, language, applianceType ? { applianceType, brand } : undefined));
  };

  const confirm = () => {
    if (!found?.appliance) return;
    setSession({ sessionId: found.sessionId, appliance: found.appliance, language });
    navigate('/diagnose');
  };

  const reject = () => {
    setFound(null);
    setPhoto(null);
    setNotFound(false);
  };

  if (busy) return <div className="page"><LoadingState message={t('identify.working')} /></div>;

  if (found?.appliance) {
    return (
      <div className="page">
        <div className="page-head">
          <h1>{t('identify.confirmTitle')}</h1>
          <p className="muted small">Confirm the detected model details before describing the issue.</p>
        </div>
        <ApplianceCard appliance={found.appliance} />
        <div className="actions">
          <button className="btn btn-primary btn-lg" onClick={confirm}>
            {t('identify.confirm')}
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12h14M13 5l7 7-7 7" />
            </svg>
          </button>
          <button className="btn btn-quiet btn-lg" onClick={reject}>{t('identify.wrong')}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-head">
        <h1>{t('identify.title')}</h1>
        {!manual && <p className="muted">{t('identify.hint')}</p>}
      </div>

      {notFound && (
        <div className="notice" role="status">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9.5" />
            <path d="M12 8v4.5M12 16v.01" />
          </svg>
          <div>
            <strong>{t('identify.notFoundTitle')}</strong>
            <p>{t('identify.notFoundText')}</p>
          </div>
        </div>
      )}

      {!manual && (
        <section className="card">
          <CameraCapture file={photo} onChange={setPhoto} />
          {!!error && <ErrorBox error={error} onRetry={identifyPhoto} />}
          <button className="btn btn-primary btn-wide btn-lg" disabled={!photo} onClick={identifyPhoto}>
            {t('identify.cta')}
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12h14M13 5l7 7-7 7" />
            </svg>
          </button>
          <div className="divider-text">or</div>
          <button className="link" onClick={() => setManual(true)}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 7h16M4 12h10M4 17h14" />
            </svg>
            {t('identify.manualLink')}
          </button>
        </section>
      )}

      {manual && (
        <section className="card">
          <div className="field">
            <label htmlFor="type">{t('identify.typeLabel')}</label>
            <select id="type" value={applianceType} onChange={(e) => setApplianceType(e.target.value)}>
              <option value="">{t('identify.typeAny')}</option>
              {APPLIANCE_TYPES.map((tp) => <option key={tp} value={tp}>{tp.replace('_', ' ')}</option>)}
            </select>
          </div>
          {applianceType && (
            <div className="field">
              <label htmlFor="brand">{t('identify.brandLabel')}</label>
              <input id="brand" type="text" value={brand} placeholder="e.g. LG, Samsung, Bajaj" onChange={(e) => setBrand(e.target.value)} />
            </div>
          )}
          <div className="field">
            <label htmlFor="model">{t('identify.manualLabel')}</label>
            <input
              id="model"
              type="text"
              inputMode="text"
              autoCapitalize="characters"
              autoComplete="off"
              value={model}
              placeholder={t('identify.manualPlaceholder')}
              onChange={(e) => setModel(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && identifyManual()}
            />
          </div>
          {!!error && <ErrorBox error={error} onRetry={identifyManual} />}
          <button className="btn btn-primary btn-wide btn-lg" disabled={!model.trim() && !applianceType} onClick={identifyManual}>
            {t('identify.manualCta')}
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
          </button>
          <div className="divider-text">or</div>
          <button className="link" onClick={() => { setManual(false); setNotFound(false); }}>
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
              <circle cx="12" cy="13" r="3" />
            </svg>
            {t('identify.title')}
          </button>
        </section>
      )}
    </div>
  );
}
