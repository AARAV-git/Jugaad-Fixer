import { useT } from '../i18n';
import type { Appliance } from '../types';

function titleCase(s: string) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

export default function ApplianceCard({ appliance }: { appliance: Appliance }) {
  const { t } = useT();
  const specs = Object.entries(appliance.specs ?? {});
  return (
    <div className="card appliance">
      <div className="appliance-head">
        <div className="appliance-identity">
          <span className="appliance-avatar" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="4" y="3" width="16" height="18" rx="3" />
              <circle cx="12" cy="13" r="4" />
              <path d="M8 7h8" />
            </svg>
          </span>
          <div>
            <div className="appliance-brand">{appliance.brand}</div>
            <div className="appliance-model">
              {titleCase(appliance.type.replace(/_/g, ' '))} · {appliance.model}
            </div>
          </div>
        </div>
        <span className="match-badge">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 12.5l5 5L19 7" />
          </svg>
          Matched
        </span>
      </div>

      <dl className="spec-grid">
        <div className="spec-item"><dt>{t('appliance.type')}</dt><dd>{titleCase(appliance.type.replace(/_/g, ' '))}</dd></div>
        <div className="spec-item"><dt>{t('appliance.brand')}</dt><dd>{appliance.brand}</dd></div>
        <div className="spec-item"><dt>{t('appliance.model')}</dt><dd>{appliance.model}</dd></div>
        {specs.map(([k, v]) => (
          <div className="spec-item" key={k}><dt>{titleCase(k.replace(/_/g, ' '))}</dt><dd>{String(v)}</dd></div>
        ))}
      </dl>
    </div>
  );
}
