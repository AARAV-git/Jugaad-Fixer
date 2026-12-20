import { useEffect, useRef, useState } from 'react';
import { useT } from '../i18n';
import { getSpeechRecognition, localeFor, type SpeechRecognitionLike } from '../utils/voice';

interface Props {
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  invalid?: boolean;
}

export default function SymptomInput({ value, onChange, disabled, invalid }: Props) {
  const { t, language } = useT();
  const [listening, setListening] = useState(false);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const valueRef = useRef(value);
  valueRef.current = value;

  useEffect(() => () => recRef.current?.stop(), []);

  const SpeechCtor = getSpeechRecognition();

  const toggleVoice = () => {
    if (listening) {
      recRef.current?.stop();
      setListening(false);
      return;
    }
    if (!SpeechCtor) return;
    const rec = new SpeechCtor();
    rec.lang = localeFor(language);
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (e) => {
      const parts: string[] = [];
      for (let i = 0; i < e.results.length; i++) {
        const text = e.results[i]?.[0]?.transcript?.trim();
        if (text) parts.push(text);
      }
      if (parts.length) {
        const prefix = valueRef.current.trim();
        onChange(prefix ? `${prefix} ${parts.join(' ')}` : parts.join(' '));
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  };

  return (
    <div className="field">
      <div className="field-row">
        <label htmlFor="symptoms">{t('diagnose.symptomsLabel')}</label>
        {SpeechCtor && (
          <button
            type="button"
            className={`btn btn-voice ${listening ? 'listening' : 'btn-quiet'}`}
            disabled={disabled}
            onClick={toggleVoice}
          >
            {listening ? (
              <span className="rec-dot" aria-hidden="true" />
            ) : (
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z" />
                <path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3" />
              </svg>
            )}
            {listening ? t('voice.listening') : t('voice.speak')}
          </button>
        )}
      </div>
      <textarea
        id="symptoms"
        rows={4}
        value={value}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        placeholder={t('diagnose.symptomsPlaceholder')}
        onChange={(e) => onChange(e.target.value)}
      />
      {invalid && <p className="field-error">{t('symptoms.required')}</p>}
    </div>
  );
}
