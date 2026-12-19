import { useState } from 'react';
import { useT } from '../i18n';
import ScoreMeter from './ScoreMeter';
import type { Report } from '../types';

function reportText(r: Report, t: (k: string) => string, url: string): string {
  const a = r.appliance;
  if (r.shareText) return [r.shareText, url].filter(Boolean).join('\n');
  return [
    `${t('report.title')} – ${t('app.name')}`,
    `${t('report.appliance')}: ${a.brand} ${a.model} (${a.type})`,
    `${t('report.symptoms')}: ${r.reportedSymptoms}`,
    `${t('report.fault')}: ${r.likelyFault} (${t('result.confidence')} ${r.confidence}/100)`,
    `${t('report.decision')}: ${t(`decision.${r.decision}`)} (${t('result.risk')} ${r.riskScore}/100)`,
    r.escalationReason ? `${t('report.reason')}: ${r.escalationReason}` : '',
    url,
  ].filter(Boolean).join('\n');
}

export default function ReportView({ report }: { report: Report }) {
  const { t, language } = useT();
  const [copied, setCopied] = useState(false);
  const url = `${window.location.origin}/report/${encodeURIComponent(report.sessionId)}`;
  const canShare = typeof navigator !== 'undefined' && !!navigator.share;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(reportText(report, t, url));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch { /* clipboard blocked: nothing else to do */ }
  };
  const share = async () => {
    try {
      await navigator.share({ title: `${t('report.title')} – ${t('app.name')}`, text: reportText(report, t, ''), url });
    } catch { /* user cancelled */ }
  };

  const a = report.appliance;
  return (
    <article className="report">
      <div className={`stamp stamp-${report.decision}`}>{t(`decision.${report.decision}`)}</div>

      <section className="card">
        <dl className="kv kv-stack">
          <div><dt>{t('report.appliance')}</dt><dd>{a.brand} {a.model} <span className="muted">({a.type})</span></dd></div>
          <div><dt>{t('report.symptoms')}</dt><dd>{report.reportedSymptoms || '—'}</dd></div>
          <div><dt>{t('report.fault')}</dt><dd>{report.likelyFault || '—'}</dd></div>
          {report.escalationReason && (
            <div><dt>{t('report.reason')}</dt><dd>{report.escalationReason}</dd></div>
          )}
        </dl>
        {report.observations.length > 0 && (
          <div className="report-extra">
            <p className="muted small">{t('report.observations')}</p>
            <ul className="questions">{report.observations.map((o, i) => <li key={i}>{o}</li>)}</ul>
          </div>
        )}
        {!!report.spareParts?.length && (
          <div className="report-extra">
            <p className="muted small">{t('result.spareParts')}</p>
            <ul className="questions">{report.spareParts.map((p, i) => <li key={i}>{p}</li>)}</ul>
          </div>
        )}
        {report.repairVsReplaceNote && (
          <p className="note">
            <strong>{t(`rvr.${report.repairVsReplace ?? 'inspect'}`)}:</strong> {report.repairVsReplaceNote}
          </p>
        )}
        {report.cost && (
          <div className="report-extra">
            <p className="muted small">{t('report.cost')}</p>
            <p><strong>₹{report.cost.minInr.toLocaleString('en-IN')} – ₹{report.cost.maxInr.toLocaleString('en-IN')}</strong></p>
            {report.cost.note && <p className="muted small">{report.cost.note}</p>}
          </div>
        )}
        {report.imageUrls.length > 0 && (
          <div className="report-extra">
            <p className="muted small">{t('report.photos')}</p>
            <div className="report-photos">
              {report.imageUrls.map((u) => (
                <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="" loading="lazy" /></a>
              ))}
            </div>
          </div>
        )}
        <div className="meters">
          <ScoreMeter kind="confidence" label={t('result.confidence')} value={report.confidence} />
          <ScoreMeter kind="risk" label={t('result.risk')} value={report.riskScore} />
        </div>
        <p className="muted small">
          {t('report.generated')}: {new Date(report.generatedAt).toLocaleString(language === 'en' ? 'en-IN' : `${language}-IN`)}
        </p>
      </section>

      <div className="actions no-print">
        {canShare && <button className="btn btn-primary" onClick={share}>{t('report.share')}</button>}
        <button className={`btn ${canShare ? 'btn-quiet' : 'btn-primary'}`} onClick={copy}>
          {copied ? t('report.copied') : t('report.copy')}
        </button>
        <button className="btn btn-quiet" onClick={() => window.print()}>{t('report.print')}</button>
      </div>
    </article>
  );
}
