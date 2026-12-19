import { useT } from '../i18n';

interface Props {
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  invalid?: boolean;
}

// If voice is built later, add <VoiceRecorder /> beside the textarea and POST to /voice/transcribe.
export default function SymptomInput({ value, onChange, disabled, invalid }: Props) {
  const { t } = useT();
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
      {invalid && <p className="field-error">{t('symptoms.required')}</p>}
    </div>
  );
}
