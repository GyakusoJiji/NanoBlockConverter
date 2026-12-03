import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  Film,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Square,
} from 'lucide-react';
import { getNanoColorById } from '../core/nanoblock/colors';
import { AssemblyGroupingMode, AssemblyStep } from '../core/solver/types';
import { useI18n } from '../i18n/I18nContext';
import { getPartName } from '../i18n/translations';
import { PartThumbnail } from './PartThumbnail';

interface AssemblyPanelProps {
  groupingMode: AssemblyGroupingMode;
  onChangeGroupingMode: (m: AssemblyGroupingMode) => void;
  steps: AssemblyStep[];
  currentStepIndex: number;
  onChangeStepIndex: (idx: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  playbackSpeed: number;
  onChangePlaybackSpeed: (spd: number) => void;
  showGhost: boolean;
  onToggleShowGhost: () => void;
  ghostOpacity: number;
  onChangeGhostOpacity: (val: number) => void;
  dimPrevious: boolean;
  onToggleDimPrevious: () => void;
  turntableActive: boolean;
  onToggleTurntable: () => void;
  videoResolution: '720p' | '1080p';
  onChangeVideoResolution: (res: '720p' | '1080p') => void;
  isExportingVideo: boolean;
  videoProgress: number;
  videoStatus: string;
  onExportVideo: () => void;
  onCancelVideo: () => void;
  onExportHtml: () => void;
  onExportCsv: () => void;
}

export const AssemblyPanel: React.FC<AssemblyPanelProps> = ({
  groupingMode,
  onChangeGroupingMode,
  steps,
  currentStepIndex,
  onChangeStepIndex,
  isPlaying,
  onTogglePlay,
  playbackSpeed,
  onChangePlaybackSpeed,
  showGhost,
  onToggleShowGhost,
  ghostOpacity,
  onChangeGhostOpacity,
  dimPrevious,
  onToggleDimPrevious,
  turntableActive,
  onToggleTurntable,
  videoResolution,
  onChangeVideoResolution,
  isExportingVideo,
  videoProgress,
  videoStatus,
  onExportVideo,
  onCancelVideo,
  onExportHtml,
  onExportCsv,
}) => {
  const { locale, t } = useI18n();
  const maxIdx = Math.max(0, steps.length - 1);
  const clampedIdx = Math.min(currentStepIndex, maxIdx);
  const currentStep = steps[clampedIdx] ?? null;

  return (
    <div className="panel-scroll">
      <div className="panel-section">
        <h3>{t.assembly.granularityTitle}</h3>
        <div className="segmented-3">
          {([
            ['smart', t.assembly.modeSmart],
            ['brick', t.assembly.modeBrick],
            ['layer', t.assembly.modeLayer],
          ] as Array<[AssemblyGroupingMode, string]>).map(([mode, label]) => (
            <button
              key={mode}
              className={groupingMode === mode ? 'active' : ''}
              onClick={() => onChangeGroupingMode(mode)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Transport Controls */}
      <div className="panel-section">
        <div className="section-header">
          <h3>{t.assembly.playbackTitle}</h3>
          <span className="value-badge">
            {steps.length > 0 ? t.assembly.stepBadge(clampedIdx + 1, steps.length) : '0 / 0'}
          </span>
        </div>

        <div className="transport-row">
          <button
            className="btn-icon"
            onClick={() => onChangeStepIndex(0)}
            disabled={steps.length === 0 || isExportingVideo}
            title={t.assembly.firstStepTitle}
          >
            <SkipBack size={16} />
          </button>
          <button
            className="btn-icon"
            onClick={() => onChangeStepIndex(Math.max(0, clampedIdx - 1))}
            disabled={clampedIdx <= 0 || isExportingVideo}
            title={t.assembly.prevStepTitle}
          >
            <ChevronLeft size={18} />
          </button>
          <button
            className="btn btn-primary play-main-btn"
            onClick={onTogglePlay}
            disabled={steps.length === 0 || isExportingVideo}
            title={t.assembly.playPauseTitle}
          >
            {isPlaying ? <Pause size={16} /> : <Play size={16} />}
            <span>{isPlaying ? t.assembly.pause : t.assembly.play}</span>
          </button>
          <button
            className="btn-icon"
            onClick={() => onChangeStepIndex(Math.min(maxIdx, clampedIdx + 1))}
            disabled={clampedIdx >= maxIdx || isExportingVideo}
            title={t.assembly.nextStepTitle}
          >
            <ChevronRight size={18} />
          </button>
          <button
            className="btn-icon"
            onClick={() => onChangeStepIndex(maxIdx)}
            disabled={steps.length === 0 || isExportingVideo}
            title={t.assembly.lastStepTitle}
          >
            <SkipForward size={16} />
          </button>
        </div>

        <input
          type="range"
          min={0}
          max={maxIdx}
          value={clampedIdx}
          disabled={isExportingVideo || steps.length === 0}
          onChange={(e) => onChangeStepIndex(Number(e.target.value))}
        />

        <div className="field-label">
          <span>{t.assembly.playbackSpeed}</span>
          <div className="segmented-4">
            {[0.5, 1, 2, 3].map((spd) => (
              <button
                key={spd}
                className={playbackSpeed === spd ? 'active' : ''}
                onClick={() => onChangePlaybackSpeed(spd)}
              >
                {spd}×
              </button>
            ))}
          </div>
        </div>

        <label className="checkbox-row">
          <input type="checkbox" checked={showGhost} onChange={onToggleShowGhost} />
          <span>{t.assembly.showGhost}</span>
        </label>
        {showGhost && (
          <label className="mini-slider">
            <span>{t.assembly.ghostOpacity(Math.round((1 - ghostOpacity) * 100))}</span>
            <input
              type="range"
              min={80}
              max={99}
              step={1}
              value={Math.round((1 - ghostOpacity) * 100)}
              onChange={(e) => onChangeGhostOpacity((100 - Number(e.target.value)) / 100)}
            />
          </label>
        )}
        <label className="checkbox-row">
          <input type="checkbox" checked={dimPrevious} onChange={onToggleDimPrevious} />
          <span>{t.assembly.dimPrevious}</span>
        </label>
        <label className="checkbox-row">
          <input type="checkbox" checked={turntableActive} onChange={onToggleTurntable} />
          <span>{t.assembly.turntable}</span>
        </label>
      </div>

      {/* Current Step Parts List */}
      {currentStep && (
        <div className="panel-section">
          <div className="section-header">
            <h3>{t.assembly.stepPartsTitle}</h3>
            <span className="pill">
              {currentStep.isBaseplate
                ? t.assembly.baseplatePill
                : t.assembly.layerPill(currentStep.layerY + 1)}
            </span>
          </div>
          <div className="step-parts-list">
            {currentStep.partsSummary.map((ps, idx) => {
              const col = getNanoColorById(ps.colorId);
              const partName = getPartName(ps.partId, locale);
              return (
                <div key={idx} className="step-part-item">
                  <PartThumbnail
                    partId={ps.partId}
                    colorHex={col.hex}
                    translucent={col.translucent}
                    size={34}
                  />
                  <div className="step-part-text">
                    <strong>{partName}</strong>
                    <span>{locale === 'en' ? col.nameEn : col.nameJa}</span>
                  </div>
                  <div className="step-part-qty">×{ps.count}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Video & Instructions Export */}
      <div className="panel-section">
        <h3>
          <Film size={14} /> {t.assembly.exportTitle}
        </h3>

        <div className="field-label">
          <span>{t.assembly.videoResolution}</span>
          <div className="segmented-2">
            <button
              className={videoResolution === '720p' ? 'active' : ''}
              onClick={() => onChangeVideoResolution('720p')}
              disabled={isExportingVideo}
            >
              {t.assembly.res720p}
            </button>
            <button
              className={videoResolution === '1080p' ? 'active' : ''}
              onClick={() => onChangeVideoResolution('1080p')}
              disabled={isExportingVideo}
            >
              {t.assembly.res1080p}
            </button>
          </div>
        </div>

        {isExportingVideo ? (
          <div className="export-progress-box">
            <div className="export-progress-label">
              <span>{videoStatus}</span>
              <strong>{Math.round(videoProgress * 100)}%</strong>
            </div>
            <div className="progress-track">
              <div
                className="progress-fill"
                style={{ width: `${Math.round(videoProgress * 100)}%` }}
              />
            </div>
            <button className="btn btn-danger btn-full" onClick={onCancelVideo}>
              <Square size={14} /> {t.assembly.cancelExport}
            </button>
          </div>
        ) : (
          <button
            className="btn btn-accent btn-full"
            onClick={onExportVideo}
            disabled={steps.length === 0}
          >
            <Download size={15} />
            <span>{t.assembly.exportVideoBtn}</span>
          </button>
        )}

        <div className="export-secondary-btns">
          <button
            className="btn btn-outline btn-full"
            onClick={onExportHtml}
            disabled={steps.length === 0}
          >
            <FileText size={15} />
            <span>{t.assembly.exportHtmlBtn}</span>
          </button>
          <button
            className="btn btn-outline btn-full"
            onClick={onExportCsv}
            disabled={steps.length === 0}
          >
            <FileSpreadsheet size={15} />
            <span>{t.assembly.exportCsvBtn}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
