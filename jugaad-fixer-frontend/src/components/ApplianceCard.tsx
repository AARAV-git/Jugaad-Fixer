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
      <dl className="kv">
        <div><dt>{t('appliance.type')}</dt><dd>{titleCase(appliance.type)}</dd></div>
        <div><dt>{t('appliance.brand')}</dt><dd>{appliance.brand}</dd></div>
        <div><dt>{t('appliance.model')}</dt><dd>{appliance.model}</dd></div>
        {specs.map(([k, v]) => (
          <div key={k}><dt>{titleCase(k.replace(/_/g, ' '))}</dt><dd>{String(v)}</dd></div>
        ))}
      </dl>
    </div>
  );
}
