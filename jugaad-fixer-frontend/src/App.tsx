import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import HomePage from './pages/HomePage';
import IdentifyPage from './pages/IdentifyPage';
import DiagnosePage from './pages/DiagnosePage';
import ResultPage from './pages/ResultPage';
import ReportPage from './pages/ReportPage';
import LanguageSelector from './components/LanguageSelector';
import { useT } from './i18n';

const STEPS = [
  { path: '/identify', label: 'Identify' },
  { path: '/diagnose', label: 'Diagnose' },
  { path: '/result', label: 'Verdict' },
];

function stepIndexFor(pathname: string): number {
  if (pathname.startsWith('/identify')) return 0;
  if (pathname.startsWith('/diagnose')) return 1;
  if (pathname.startsWith('/result') || pathname.startsWith('/report')) return 2;
  return -1;
}

export default function App() {
  const { t } = useT();
  const { pathname } = useLocation();
  // Home and Diagnose already show the full language selector inside the page.
  const showHeaderLang = pathname !== '/' && pathname !== '/diagnose';
  const currentStep = stepIndexFor(pathname);

  return (
    <div className="shell">
      <header className="topbar no-print">
        <div className="topbar-inner">
          <Link to="/" className="brand" aria-label={t('app.name')}>
            <img src="/icon-192.png" width="32" height="32" alt="" />
            <span>{t('app.name')}</span>
          </Link>
          {showHeaderLang && <LanguageSelector compact />}
        </div>
        {currentStep >= 0 && (
          <nav className="stepper" aria-label="Progress">
            {STEPS.map((step, i) => {
              const state = i < currentStep ? 'done' : i === currentStep ? 'active' : '';
              return (
                <div key={step.path} style={{ display: 'contents' }}>
                  <span className={`step-item ${state}`}>
                    <span className="step-dot" aria-hidden="true">
                      {i < currentStep ? (
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M5 12.5l5 5L19 7" />
                        </svg>
                      ) : (
                        i + 1
                      )}
                    </span>
                    {step.label}
                  </span>
                  {i < STEPS.length - 1 && <span className={`step-line${i < currentStep ? ' done' : ''}`} aria-hidden="true" />}
                </div>
              );
            })}
          </nav>
        )}
      </header>
      <main>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/identify" element={<IdentifyPage />} />
          <Route path="/diagnose" element={<DiagnosePage />} />
          <Route path="/result" element={<ResultPage />} />
          <Route path="/report/:sessionId?" element={<ReportPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <footer className="app-footer no-print">
        <span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 2l7 3.5v6c0 5-3.2 9.1-7 10.5-3.8-1.4-7-5.5-7-10.5v-6L12 2z" />
          </svg>
          Safety-first repair guide · Always switch off power before inspecting
        </span>
      </footer>
    </div>
  );
}
