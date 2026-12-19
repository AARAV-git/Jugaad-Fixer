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
      <label htmlFor="symptoms">{t('diagnose.symptomsLabel')}</label>
      <textarea
        id="symptoms"
        rows={4}
        value={value}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        placeholder={t('diagnose.symptomsPlaceholder')}
        onChange={(e) => onChange(e.target.value)}
      />
      {SpeechCtor && (
        <button
          type="button"
          className={`btn ${listening ? 'btn-primary' : 'btn-quiet'}`}
          disabled={disabled}
          onClick={toggleVoice}
        >
          {listening ? t('voice.listening') : t('voice.speak')}
        </button>
      )}
      {invalid && <p className="field-error">{t('symptoms.required')}</p>}
    </div>
  );
}
