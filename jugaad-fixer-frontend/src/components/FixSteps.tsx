import { useT } from '../i18n';

export default function FixSteps({ steps }: { steps: string[] }) {
  const { t } = useT();
  return (
    <section className="card">
      <h2>{t('result.stepsTitle')}</h2>
      <ol className="steps">
        {steps.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ol>
      <p className="note note-warn">{t('result.stepsWarn')}</p>
    </section>
  );
}
