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
      <div className="report-header">
        <div className={`stamp stamp-${report.decision}`}>{t(`decision.${report.decision}`)}</div>
        <span className="muted small">
          {t('report.generated')}: {new Date(report.generatedAt).toLocaleString(language === 'en' ? 'en-IN' : `${language}-IN`)}
        </span>
      </div>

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
          <div className="report-section">
            <span className="section-label">{t('report.observations')}</span>
            <ul className="questions">{report.observations.map((o, i) => <li key={i}>{o}</li>)}</ul>
          </div>
        )}

        {!!report.spareParts?.length && (
          <div className="report-section">
            <span className="section-label">{t('result.spareParts')}</span>
            <div className="part-chips">
              {report.spareParts.map((p, i) => <span className="part-chip" key={i}>{p}</span>)}
            </div>
          </div>
        )}

        {report.repairVsReplaceNote && (
          <p className="note">
            <strong>{t(`rvr.${report.repairVsReplace ?? 'inspect'}`)}:</strong> {report.repairVsReplaceNote}
          </p>
        )}

        {report.cost && (
          <div className="cost-box">
            <span className="section-label">{t('report.cost')}</span>
            <p className="cost-range">₹{report.cost.minInr.toLocaleString('en-IN')} – ₹{report.cost.maxInr.toLocaleString('en-IN')}</p>
            {report.cost.note && <p className="muted small">{report.cost.note}</p>}
          </div>
        )}

        {report.imageUrls.length > 0 && (
          <div className="report-section">
            <span className="section-label">{t('report.photos')}</span>
            <div className="report-photos">
              {report.imageUrls.map((u) => (
                <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="" loading="lazy" /></a>
              ))}
            </div>
          </div>
        )}

        <div className="report-section">
          <div className="meters">
            <ScoreMeter kind="confidence" label={t('result.confidence')} value={report.confidence} />
            <ScoreMeter kind="risk" label={t('result.risk')} value={report.riskScore} />
          </div>
        </div>
      </section>

      <div className="actions no-print">
        {canShare && <button className="btn btn-primary" onClick={share}>{t('report.share')}</button>}
        <button className={`btn ${canShare ? 'btn-quiet' : 'btn-primary'}`} onClick={copy}>
          {copied ? (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12.5l5 5L19 7" />
            </svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="9" y="9" width="12" height="12" rx="2" />
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </svg>
          )}
          {copied ? t('report.copied') : t('report.copy')}
        </button>
        <button className="btn btn-quiet" onClick={() => window.print()}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
            <rect x="6" y="14" width="12" height="8" />
          </svg>
          {t('report.print')}
        </button>
      </div>
    </article>
  );
}
