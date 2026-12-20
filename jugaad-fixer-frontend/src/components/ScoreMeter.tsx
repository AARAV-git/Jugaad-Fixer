interface Props {
  label: string;
  value: number; // 0-100 integer
  /** confidence: high is good. risk: high is bad. */
  kind: 'confidence' | 'risk';
}

function tone(kind: Props['kind'], v: number): 'good' | 'warn' | 'bad' {
  if (kind === 'confidence') return v >= 70 ? 'good' : v >= 40 ? 'warn' : 'bad';
  return v <= 30 ? 'good' : v <= 60 ? 'warn' : 'bad';
}

function badgeLabel(kind: Props['kind'], t: 'good' | 'warn' | 'bad'): string {
  if (kind === 'confidence') return t === 'good' ? 'High' : t === 'warn' ? 'Medium' : 'Low';
  return t === 'good' ? 'Low' : t === 'warn' ? 'Moderate' : 'High';
}

export default function ScoreMeter({ label, value, kind }: Props) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  const currentTone = tone(kind, v);
  return (
    <div className="meter">
      <div className="meter-head">
        <span>{label}</span>
        <span className="meter-val">
          <span className={`meter-badge tone-${currentTone}`}>{badgeLabel(kind, currentTone)}</span>
          <strong>{v}<small>/100</small></strong>
        </span>
      </div>
      <div className={`meter-track tone-${currentTone}`} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={v}>
        <div className="meter-fill" style={{ width: `${v}%` }} />
      </div>
    </div>
  );
}
