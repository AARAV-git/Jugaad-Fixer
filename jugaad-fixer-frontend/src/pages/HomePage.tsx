import { useNavigate } from 'react-router-dom';
import { useEffect } from 'react';
import LanguageSelector from '../components/LanguageSelector';
import { useSession } from '../hooks/useSession';
import { useT } from '../i18n';

export default function HomePage() {
  const { t } = useT();
  const { reset } = useSession();
  const navigate = useNavigate();

  // Landing on Home always means a fresh repair.
  useEffect(() => { reset(); }, [reset]);

  return (
    <div className="page home">
      <img className="home-logo" src="/icon-192.png" width="88" height="88" alt="" />
      <h1 className="home-title">{t('home.title')}</h1>
      <p className="lead">{t('home.subtitle')}</p>

      <ul className="points">
        <li>{t('home.point1')}</li>
        <li>{t('home.point2')}</li>
        <li>{t('home.point3')}</li>
      </ul>

      <LanguageSelector />

      <button className="btn btn-primary btn-wide" onClick={() => navigate('/identify')}>
        {t('home.start')}
      </button>
    </div>
  );
}
