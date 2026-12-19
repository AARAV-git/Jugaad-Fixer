import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import HomePage from './pages/HomePage';
import IdentifyPage from './pages/IdentifyPage';
import DiagnosePage from './pages/DiagnosePage';
import ResultPage from './pages/ResultPage';
import ReportPage from './pages/ReportPage';
import LanguageSelector from './components/LanguageSelector';
import { useT } from './i18n';

export default function App() {
  const { t } = useT();
  const { pathname } = useLocation();
  // Home and Diagnose already show the full language selector inside the page.
  const showHeaderLang = pathname !== '/' && pathname !== '/diagnose';

  return (
    <div className="shell">
      <header className="topbar no-print">
        <Link to="/" className="brand" aria-label={t('app.name')}>
          <img src="/icon-192.png" width="32" height="32" alt="" />
          <span>{t('app.name')}</span>
        </Link>
        {showHeaderLang && <LanguageSelector compact />}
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
    </div>
  );
}
