import React from 'react';
import { ArrowRight, CheckCircle2, RefreshCw, ShieldCheck } from 'lucide-react';
import { PalettePreset } from '../core/nanoblock/colors';
import { BaseplateOption } from '../core/nanoblock/catalog';
import { BuildabilityReport, HollowMode, SolverOptions, SupportMode } from '../core/solver/types';
import { SolveResult } from '../core/solver/brickSolver';

interface ConvertPanelProps {
  options: SolverOptions;
  onChangeOptions: (updater: (prev: SolverOptions) => SolverOptions) => void;
  onReconvert: () => void;
  solveResult: SolveResult | null;
  isConverting: boolean;
  onGoToBrickEditor: () => void;
  onGoToAssembly: () => void;
}

export const ConvertPanel: React.FC<ConvertPanelProps> = ({
  options,
  onChangeOptions,
  onReconvert,
  solveResult,
  isConverting,
  onGoToBrickEditor,
  onGoToAssembly,
}) => {
  const report: BuildabilityReport | null = solveResult?.report ?? null;

  return (
    <div className="panel-scroll">
      <div className="panel-section">
        <div className="section-header">
          <h3>カラー・パレット</h3>
        </div>
        <div className="segmented-3">
          {([
            ['starter12', '基本12色'],
            ['standard27', '標準27色'],
            ['all33', '全33色(クリア)'],
          ] as Array<[PalettePreset, string]>).map(([val, label]) => (
            <button
              key={val}
              className={options.palettePreset === val ? 'active' : ''}
              onClick={() => onChangeOptions((p) => ({ ...p, palettePreset: val }))}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="panel-section">
        <h3>
          <ShieldCheck size={14} /> 実物組立保証・構造設定
        </h3>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={options.strictBuildability}
            onChange={(e) =>
              onChangeOptions((p) => ({ ...p, strictBuildability: e.target.checked }))
            }
          />
          <span>実物組立性を厳格保証（宙浮きゼロ）</span>
        </label>

        <label className="field-label">
          <span>オーバーハング補強方式</span>
          <select
            value={options.supportMode}
            onChange={(e) =>
              onChangeOptions((p) => ({ ...p, supportMode: e.target.value as SupportMode }))
            }
          >
            <option value="clear_pillars">透明クリア柱で目立たず補強（推奨）</option>
            <option value="solid_match">本体同色ブロックで補強</option>
            <option value="none">自動補強なし（警告のみ表示）</option>
          </select>
        </label>

        <label className="field-label">
          <span>土台ベースプレート</span>
          <select
            value={options.baseplate}
            onChange={(e) =>
              onChangeOptions((p) => ({
                ...p,
                baseplate: e.target.value as BaseplateOption,
              }))
            }
          >
            <option value="none">なし（モデル底面で自立）</option>
            <option value="10x10">10×10 ベースプレート (40×40mm)</option>
            <option value="20x20">20×20 ベースプレート (80×80mm)</option>
          </select>
        </label>

        <div className="field-label">
          <span>中空化・部品数削減</span>
          <div className="segmented-3">
            {([
              ['solid', '中実 (なし)'],
              ['shell_2stud', '標準中空'],
              ['smart_hollow', 'スマート省略'],
            ] as Array<[HollowMode, string]>).map(([mode, label]) => (
              <button
                key={mode}
                className={options.hollowMode === mode ? 'active' : ''}
                onClick={() => onChangeOptions((p) => ({ ...p, hollowMode: mode }))}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {options.hollowMode === 'smart_hollow' && (
          <div className="hint-banner">
            モデル形状と強度を保てる内部ピースを自動検証して省略します。
          </div>
        )}

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={options.internalColorBridging}
            onChange={(e) =>
              onChangeOptions((p) => ({ ...p, internalColorBridging: e.target.checked }))
            }
          />
          <span>内部カラー継ぎ目またぎ結合（強度優先）</span>
        </label>

        <div className="field-label">
          <span>形状の簡素化・ノイズ除去</span>
          <div className="segmented-3">
            {([0, 1, 2] as const).map((lvl) => (
              <button
                key={lvl}
                className={options.simplifyStrength === lvl ? 'active' : ''}
                onClick={() => onChangeOptions((p) => ({ ...p, simplifyStrength: lvl }))}
              >
                {['なし', '標準', '強 (滑らか)'][lvl]}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="panel-section">
        <h3>使用パーツ種類 (Kawada公式形状)</h3>
        <div className="parts-toggle-list">
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={options.useCornerBricks}
              onChange={(e) =>
                onChangeOptions((p) => ({ ...p, useCornerBricks: e.target.checked }))
              }
            />
            <span>L字コーナー (2×2 L字) を使用</span>
          </label>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={options.useSlopes}
              onChange={(e) =>
                onChangeOptions((p) => ({ ...p, useSlopes: e.target.checked }))
              }
            />
            <span>スロープ（斜め 1×2 / 2×2）を天面仕上げに使う</span>
          </label>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={options.useRounds}
              onChange={(e) =>
                onChangeOptions((p) => ({ ...p, useRounds: e.target.checked }))
              }
            />
            <span>丸ブロック（1×1R / 2×2R）を先端・円柱に使う</span>
          </label>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={options.useFlats}
              onChange={(e) =>
                onChangeOptions((p) => ({ ...p, useFlats: e.target.checked }))
              }
            />
            <span>フラット（ポッチなし）で最上面を滑らかに</span>
          </label>
        </div>
      </div>

      {solveResult && report && (
        <div className="panel-section">
          <div className="info-box">
            <div className="info-row">
              <span>変換結果パーツ総数</span>
              <strong>{report.totalBricks.toLocaleString()} 個</strong>
            </div>
            <div className="info-row">
              <span>相互ロック結合率</span>
              <strong>{Math.round(report.interlockingCrossSeamRatio * 100)}%</strong>
            </div>
            <div className="info-row">
              <span>スロープ / 丸 / フラット</span>
              <strong>
                {solveResult.stats.slopeBricks} / {solveResult.stats.roundBricks} /{' '}
                {solveResult.stats.flatBricks}
              </strong>
            </div>
            {solveResult.stats.autoSupportBricks > 0 && (
              <div className="info-row">
                <span>自動補強パーツ数</span>
                <strong>{solveResult.stats.autoSupportBricks} 個</strong>
              </div>
            )}
            {solveResult.stats.savedBricks > 0 ? (
              <div className="info-row">
                <span>中空省略による削減</span>
                <strong>-{solveResult.stats.savedBricks} パーツ</strong>
              </div>
            ) : (
              solveResult.stats.hollowedVoxels > 0 && (
                <div className="info-row">
                  <span>中空化セル数</span>
                  <strong>-{solveResult.stats.hollowedVoxels} セル</strong>
                </div>
              )
            )}
            <div className="info-row">
              <span>組立判定</span>
              <strong className={report.isBuildable ? 'text-ok' : 'text-err'}>
                <CheckCircle2 size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                {report.isBuildable ? `組立可能 (スコア ${report.score})` : `要修正 (${report.score})`}
              </strong>
            </div>
          </div>
        </div>
      )}

      <div className="panel-footer stack-btns">
        <button className="btn btn-primary btn-full" onClick={onReconvert} disabled={isConverting}>
          <RefreshCw size={15} className={isConverting ? 'spin' : ''} />
          <span>{isConverting ? '再変換中...' : '設定を反映して再変換'}</span>
        </button>
        <div className="btn-row-2">
          <button className="btn btn-outline" onClick={onGoToBrickEditor} disabled={!solveResult}>
            <span>微調整へ</span>
            <ArrowRight size={14} />
          </button>
          <button className="btn btn-accent" onClick={onGoToAssembly} disabled={!solveResult}>
            <span>組立アニメ</span>
            <ArrowRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
};
