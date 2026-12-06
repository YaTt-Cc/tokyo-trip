import { Layers } from 'lucide-react';

interface PlannedFeature {
  title: string;
  detail: string;
}

interface ModulePreviewViewProps {
  title: string;
  jpLabel: string;
  phaseBadge: string;
  lead: string;
  recordLabel: string;
  recordCount: number;
  features: PlannedFeature[];
}

export function ModulePreviewView({
  title,
  jpLabel,
  phaseBadge,
  lead,
  recordLabel,
  recordCount,
  features,
}: ModulePreviewViewProps) {
  return (
    <div className="view-frame">
      <div className="page-head">
        <div className="page-head-row">
          <h1 className="page-title">{title}</h1>
          <span className="page-jp">{jpLabel}</span>
        </div>
        <p className="page-lead">{lead}</p>
      </div>

      <div className="paper-panel paper-panel--tinted" style={{ marginBottom: 'var(--space-5)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Layers size={16} strokeWidth={1.75} style={{ color: 'var(--indigo)' }} />
            <span style={{ fontSize: 'var(--text-sm)', fontWeight: 600 }}>
              資料層已接通（{recordLabel}）
            </span>
          </div>
          <span className="tag tag--indigo mono">{recordCount} 筆</span>
        </div>
      </div>

      <section className="section-block">
        <div className="section-head">
          <h2 className="section-title">預定功能規格</h2>
          <span className="section-meta">{phaseBadge}</span>
        </div>

        <ul className="ruled-list">
          {features.map((feat) => (
            <li key={feat.title} className="ruled-row">
              <div className="ruled-row-main">
                <div className="ruled-row-title">{feat.title}</div>
                <p className="ruled-row-desc">{feat.detail}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
