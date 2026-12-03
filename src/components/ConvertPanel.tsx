import React from 'react';
import { ArrowRight, CheckCircle2, RefreshCw, ShieldCheck } from 'lucide-react';
import { PalettePreset } from '../core/nanoblock/colors';
import { BaseplateOption } from '../core/nanoblock/catalog';
import { BuildabilityReport, HollowMode, SolverOptions, SupportMode } from '../core/solver/types';
import { SolveResult } from '../core/solver/brickSolver';
import { useI18n } from '../i18n/I18nContext';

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
  const { t } = useI18n();
  const report: BuildabilityReport | null = solveResult?.report ?? null;

  return (
    <div className="panel-scroll">
      <div className="panel-section">
        <div className="section-header">
          <h3>{t.convert.paletteTitle}</h3>
        </div>
        <div className="segmented-3">
          {([
            ['starter12', t.convert.presetStarter12],
            ['standard27', t.convert.presetStandard27],
            ['all33', t.convert.presetAll33],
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
          <ShieldCheck size={14} /> {t.convert.basicSettingsTitle}
        </h3>

        <label className="field-label">
          <span>{t.convert.baseplateLabel}</span>
          <select
            value={options.baseplate}
            onChange={(e) =>
              onChangeOptions((p) => ({
                ...p,
                baseplate: e.target.value as BaseplateOption,
              }))
            }
          >
            <option value="none">{t.convert.baseplateNone}</option>
            <option value="10x10">{t.convert.baseplate10x10}</option>
            <option value="20x20">{t.convert.baseplate20x20}</option>
          </select>
        </label>

        <div className="field-label">
          <span>{t.convert.hollowModeLabel}</span>
          <div className="segmented-3">
            {([
              ['solid', t.convert.hollowSolid],
              ['shell_2stud', t.convert.hollowShell],
              ['smart_hollow', t.convert.hollowSmart],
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
          <div className="hint-banner">{t.convert.smartHollowHint}</div>
        )}
      </div>

      <div className="panel-section">
        <h3>{t.convert.partTypesTitle}</h3>
        <div className="parts-toggle-list">
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={options.useCornerBricks}
              onChange={(e) =>
                onChangeOptions((p) => ({ ...p, useCornerBricks: e.target.checked }))
              }
            />
            <span>{t.convert.useCornerBricks}</span>
          </label>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={options.useSlopes}
              onChange={(e) =>
                onChangeOptions((p) => ({ ...p, useSlopes: e.target.checked }))
              }
            />
            <span>{t.convert.useSlopes}</span>
          </label>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={options.useRounds}
              onChange={(e) =>
                onChangeOptions((p) => ({ ...p, useRounds: e.target.checked }))
              }
            />
            <span>{t.convert.useRounds}</span>
          </label>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={options.useFlats}
              onChange={(e) =>
                onChangeOptions((p) => ({ ...p, useFlats: e.target.checked }))
              }
            />
            <span>{t.convert.useFlats}</span>
          </label>
        </div>
      </div>

      <details className="panel-accordion">
        <summary>
          <span className="accordion-title">{t.convert.advancedSettingsTitle}</span>
        </summary>
        <div className="accordion-body">
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={options.strictBuildability}
              onChange={(e) =>
                onChangeOptions((p) => ({ ...p, strictBuildability: e.target.checked }))
              }
            />
            <span>{t.convert.strictBuildability}</span>
          </label>

          <label className="field-label">
            <span>{t.convert.overhangSupport}</span>
            <select
              value={options.supportMode}
              onChange={(e) =>
                onChangeOptions((p) => ({ ...p, supportMode: e.target.value as SupportMode }))
              }
            >
              <option value="clear_pillars">{t.convert.supportClearPillars}</option>
              <option value="solid_match">{t.convert.supportSolidMatch}</option>
              <option value="none">{t.convert.supportNone}</option>
            </select>
          </label>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={options.minimizeSupports !== false}
              disabled={options.supportMode === 'none'}
              onChange={(e) =>
                onChangeOptions((p) => ({ ...p, minimizeSupports: e.target.checked }))
              }
            />
            <span>{t.convert.minimizeSupports}</span>
          </label>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={options.internalColorBridging}
              onChange={(e) =>
                onChangeOptions((p) => ({ ...p, internalColorBridging: e.target.checked }))
              }
            />
            <span>{t.convert.internalColorBridging}</span>
          </label>

          <div className="field-label">
            <span>{t.convert.simplifyNoiseLabel}</span>
            <div className="segmented-3">
              {([0, 1, 2] as const).map((lvl) => (
                <button
                  key={lvl}
                  className={options.simplifyStrength === lvl ? 'active' : ''}
                  onClick={() => onChangeOptions((p) => ({ ...p, simplifyStrength: lvl }))}
                >
                  {t.convert.simplifyStrengths[lvl]}
                </button>
              ))}
            </div>
          </div>
        </div>
      </details>

      {solveResult && report && (
        <div className="panel-section">
          <div className="info-box">
            <div className="info-row">
              <span>{t.convert.totalParts}</span>
              <strong>{t.convert.partsCount(report.totalBricks)}</strong>
            </div>
            <div className="info-row">
              <span>{t.convert.interlockingRatio}</span>
              <strong>{Math.round(report.interlockingCrossSeamRatio * 100)}%</strong>
            </div>
            <div className="info-row">
              <span>{t.convert.specialPartsSummary}</span>
              <strong>
                {solveResult.stats.slopeBricks} / {solveResult.stats.roundBricks} /{' '}
                {solveResult.stats.flatBricks}
              </strong>
            </div>
            {solveResult.stats.autoSupportBricks > 0 && (
              <div className="info-row">
                <span>{t.convert.autoSupportParts}</span>
                <strong>{t.convert.partsCount(solveResult.stats.autoSupportBricks)}</strong>
              </div>
            )}
            {solveResult.stats.savedBricks > 0 ? (
              <div className="info-row">
                <span>{t.convert.hollowSavedParts}</span>
                <strong>{t.convert.savedPartsValue(solveResult.stats.savedBricks)}</strong>
              </div>
            ) : (
              solveResult.stats.hollowedVoxels > 0 && (
                <div className="info-row">
                  <span>{t.convert.hollowedCells}</span>
                  <strong>{t.convert.hollowedCellsValue(solveResult.stats.hollowedVoxels)}</strong>
                </div>
              )
            )}
            <div className="info-row">
              <span>{t.convert.buildStatus}</span>
              <strong className={report.isBuildable ? 'text-ok' : 'text-err'}>
                <CheckCircle2 size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                {report.isBuildable
                  ? t.convert.buildableScore(report.score)
                  : t.convert.needsFixScore(report.score)}
              </strong>
            </div>
          </div>
        </div>
      )}

      <div className="panel-footer stack-btns">
        <button className="btn btn-primary btn-full" onClick={onReconvert} disabled={isConverting}>
          <RefreshCw size={15} className={isConverting ? 'spin' : ''} />
          <span>{isConverting ? t.convert.reconverting : t.convert.reconvert}</span>
        </button>
        <div className="btn-row-2">
          <button className="btn btn-outline" onClick={onGoToBrickEditor} disabled={!solveResult}>
            <span>{t.convert.goToBrickEditor}</span>
            <ArrowRight size={14} />
          </button>
          <button className="btn btn-accent" onClick={onGoToAssembly} disabled={!solveResult}>
            <span>{t.convert.goToAssembly}</span>
            <ArrowRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
};
