import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { BaseplateOption } from '../core/nanoblock/catalog';
import { LAYER_HEIGHT_MM, STUD_PITCH_MM } from '../core/nanoblock/constants';
import { BomEntry, BuildabilityReport } from '../core/solver/types';
import { useI18n } from '../i18n/I18nContext';
import { PartThumbnail } from './PartThumbnail';

interface BuildabilityAuditDrawerProps {
  report: BuildabilityReport | null;
  bom: BomEntry[];
  recommendedBaseplate?: BaseplateOption;
  onEnableRecommendedBaseplate: (bp: BaseplateOption) => void;
  onHighlightBrickIds: (ids: string[]) => void;
  onExportCsv: () => void;
}

export const BuildabilityAuditDrawer: React.FC<BuildabilityAuditDrawerProps> = ({
  report,
  bom,
  recommendedBaseplate,
  onEnableRecommendedBaseplate,
  onHighlightBrickIds,
  onExportCsv,
}) => {
  const { locale, t } = useI18n();

  if (!report) {
    return (
      <aside className="right-drawer">
        <div className="drawer-empty">{t.audit.emptyMessage}</div>
      </aside>
    );
  }

  const spanX = report.baseBounds.maxX - report.baseBounds.minX + 1;
  const spanZ = report.baseBounds.maxZ - report.baseBounds.minZ + 1;
  const totalParts = bom.reduce((s, item) => s + item.count, 0);

  return (
    <aside className="right-drawer">
      <div className="drawer-section">
        <div className="section-header">
          <h3>{t.audit.title}</h3>
          <span className={`status-pill ${report.isBuildable ? 'ok' : 'warn'}`}>
            {report.isBuildable ? (
              <>
                <ShieldCheck size={13} /> {t.audit.buildableOk}
              </>
            ) : (
              <>
                <ShieldAlert size={13} /> {t.audit.needsFix}
              </>
            )}
          </span>
        </div>

        <div className="score-card">
          <div className="score-ring">
            <span className="score-num">{report.score}</span>
            <span className="score-label">{t.audit.scoreUnit}</span>
          </div>
          <div className="score-metrics">
            <div>{t.audit.totalPartsLabel} <strong>{t.audit.totalPartsValue(totalParts)}</strong></div>
            <div>{t.audit.footprintLabel} <strong>{t.audit.footprintValue(spanX, spanZ)}</strong></div>
            <div>{t.audit.physicalSizeLabel} <strong>{(spanX * STUD_PITCH_MM).toFixed(0)}×{(spanZ * STUD_PITCH_MM).toFixed(0)} mm</strong></div>
            <div>{t.audit.layerPitchLabel} <strong>{t.audit.layerPitchValue(LAYER_HEIGHT_MM)}</strong></div>
            <div>{t.audit.crossSeamLabel} <strong>{Math.round(report.interlockingCrossSeamRatio * 100)}%</strong></div>
          </div>
        </div>

        {report.issues.length === 0 ? (
          <div className="ok-banner">
            <CheckCircle2 size={15} />
            <span>{t.audit.okBanner}</span>
          </div>
        ) : (
          <div className="issues-list">
            {report.issues.map((issue, i) => (
              <div
                key={i}
                className={`issue-card ${issue.severity}`}
                onClick={() => onHighlightBrickIds(issue.brickIds)}
                title={t.audit.issueClickTitle}
              >
                <AlertTriangle size={14} />
                <span>{locale === 'en' ? issue.messageEn : issue.messageJa}</span>
              </div>
            ))}
            {recommendedBaseplate && (
              <button
                className="btn btn-primary btn-full"
                onClick={() => onEnableRecommendedBaseplate(recommendedBaseplate)}
              >
                {t.audit.enableRecommendedBaseplate(recommendedBaseplate)}
              </button>
            )}
          </div>
        )}
      </div>

      <div className="drawer-section drawer-bom">
        <div className="section-header">
          <h3>{t.audit.bomTitle(bom.length)}</h3>
          <button className="btn-xs" onClick={onExportCsv} title={t.audit.csvTitle}>
            <FileSpreadsheet size={12} /> CSV
          </button>
        </div>

        <div className="bom-scroll">
          {bom.map((item, idx) => (
            <div key={idx} className="bom-row">
              <PartThumbnail
                partId={item.partId}
                colorHex={item.colorHex}
                translucent={item.translucent}
                size={30}
              />
              <div className="bom-info">
                <div className="bom-part">
                  {locale === 'en' ? item.partNameEn : item.partNameJa}
                </div>
                <div className="bom-color">
                  <span className="mini-dot" style={{ background: item.colorHex }} />
                  {locale === 'en' ? item.colorNameEn : item.colorNameJa}
                </div>
              </div>
              <div className="bom-qty">×{item.count}</div>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
};
