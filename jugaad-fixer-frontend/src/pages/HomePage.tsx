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
      <section className="hero-card">
        <div className="hero-top">
          <img className="home-logo" src="/icon-192.png" width="64" height="64" alt="" />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <span className="hero-badge">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 2l7 3.5v6c0 5-3.2 9.1-7 10.5-3.8-1.4-7-5.5-7-10.5v-6L12 2z" />
                <path d="M9 12l2 2 4-4" />
              </svg>
              Safety-First AI Repair Guide
            </span>
            <p className="muted small" style={{ fontWeight: 600 }}>English · हिन्दी · मराठी</p>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          <h1 className="home-title">{t('home.title')}</h1>
          <p className="lead">{t('home.subtitle')}</p>
        </div>

        <div className="verdict-strip" aria-hidden="true">
          <div className="verdict-pill safe"><span className="dot" />{t('decision.allow')}</div>
          <div className="verdict-pill warn"><span className="dot" />{t('decision.need_more_info')}</div>
          <div className="verdict-pill block"><span className="dot" />{t('decision.block')}</div>
        </div>

        <ul className="feature-grid">
          <li className="feature-item">
            <span className="feature-icon" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
                <circle cx="12" cy="13" r="3.2" />
              </svg>
            </span>
            <span className="feature-text">{t('home.point1')}</span>
          </li>
          <li className="feature-item">
            <span className="feature-icon" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z" />
                <path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3" />
              </svg>
            </span>
            <span className="feature-text">{t('home.point2')}</span>
          </li>
          <li className="feature-item">
            <span className="feature-icon" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 2l7 3.5v6c0 5-3.2 9.1-7 10.5-3.8-1.4-7-5.5-7-10.5v-6L12 2z" />
                <path d="M9 12l2 2 4-4" />
              </svg>
            </span>
            <span className="feature-text">{t('home.point3')}</span>
          </li>
        </ul>

        <div className="home-actions">
          <LanguageSelector />
          <button className="btn btn-primary btn-wide btn-lg" onClick={() => navigate('/identify')}>
            {t('home.start')}
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12h14M13 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      </section>
    </div>
  );
}
