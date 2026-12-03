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
  if (!report) {
    return (
      <aside className="right-drawer">
        <div className="drawer-empty">モデルをナノブロック変換すると構造診断と部品表が表示されます。</div>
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
          <h3>実物組立性チェック</h3>
          <span className={`status-pill ${report.isBuildable ? 'ok' : 'warn'}`}>
            {report.isBuildable ? (
              <>
                <ShieldCheck size={13} /> 組立OK
              </>
            ) : (
              <>
                <ShieldAlert size={13} /> 要調整
              </>
            )}
          </span>
        </div>

        <div className="score-card">
          <div className="score-ring">
            <span className="score-num">{report.score}</span>
            <span className="score-label">点</span>
          </div>
          <div className="score-metrics">
            <div>総パーツ数: <strong>{totalParts} 個</strong></div>
            <div>横×奥行: <strong>{spanX}×{spanZ} ポッチ</strong></div>
            <div>実寸幅: <strong>{(spanX * STUD_PITCH_MM).toFixed(0)}×{(spanZ * STUD_PITCH_MM).toFixed(0)} mm</strong></div>
            <div>縦ピッチ: <strong>1段 {LAYER_HEIGHT_MM} mm</strong></div>
            <div>跨ぎロック率: <strong>{Math.round(report.interlockingCrossSeamRatio * 100)}%</strong></div>
          </div>
        </div>

        {report.issues.length === 0 ? (
          <div className="ok-banner">
            <CheckCircle2 size={15} />
            <span>宙浮き・支えなし・重複はゼロです。実際のナノブロックで安定して組み立てられます。</span>
          </div>
        ) : (
          <div className="issues-list">
            {report.issues.map((issue, i) => (
              <div
                key={i}
                className={`issue-card ${issue.severity}`}
                onClick={() => onHighlightBrickIds(issue.brickIds)}
                title="クリックで該当ブロックへ注目"
              >
                <AlertTriangle size={14} />
                <span>{issue.messageJa}</span>
              </div>
            ))}
            {recommendedBaseplate && (
              <button
                className="btn btn-primary btn-full"
                onClick={() => onEnableRecommendedBaseplate(recommendedBaseplate)}
              >
                推奨ベースプレート ({recommendedBaseplate}) をONにする
              </button>
            )}
          </div>
        )}
      </div>

      <div className="drawer-section drawer-bom">
        <div className="section-header">
          <h3>必要パーツ一覧 ({bom.length}種)</h3>
          <button className="btn-xs" onClick={onExportCsv} title="CSVダウンロード">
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
                <div className="bom-part">{item.partNameJa}</div>
                <div className="bom-color">
                  <span className="mini-dot" style={{ background: item.colorHex }} />
                  {item.colorNameJa}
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
