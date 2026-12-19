import { LANGUAGES, useT } from '../i18n';
import { useSessionContext } from '../context/SessionContext';

export default function LanguageSelector({ compact = false }: { compact?: boolean }) {
  const { language, setLanguage } = useSessionContext();
  const { t } = useT();
  return (
    <div className={`seg${compact ? ' seg-compact' : ''}`} role="radiogroup" aria-label={t('diagnose.languageLabel')}>
      {LANGUAGES.map((l) => (
        <button
          key={l.code}
          type="button"
          role="radio"
          aria-checked={language === l.code}
          className={language === l.code ? 'on' : ''}
          onClick={() => setLanguage(l.code)}
        >
          {l.label}
        </button>
      ))}
    </div>
  );
}
