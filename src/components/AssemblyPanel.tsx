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
import { getPartById } from '../core/nanoblock/catalog';
import { getNanoColorById } from '../core/nanoblock/colors';
import { AssemblyGroupingMode, AssemblyStep } from '../core/solver/types';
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
  const maxIdx = Math.max(0, steps.length - 1);
  const clampedIdx = Math.min(currentStepIndex, maxIdx);
  const currentStep = steps[clampedIdx] ?? null;

  return (
    <div className="panel-scroll">
      <div className="panel-section">
        <h3>ステップ粒度</h3>
        <div className="segmented-3">
          {([
            ['smart', 'スマート手順'],
            ['brick', '1パーツずつ'],
            ['layer', '1段ごと'],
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
          <h3>組立アニメーション再生</h3>
          <span className="value-badge">
            {steps.length > 0 ? `STEP ${clampedIdx + 1} / ${steps.length}` : '0 / 0'}
          </span>
        </div>

        <div className="transport-row">
          <button
            className="btn-icon"
            onClick={() => onChangeStepIndex(0)}
            disabled={steps.length === 0 || isExportingVideo}
            title="最初のステップへ"
          >
            <SkipBack size={16} />
          </button>
          <button
            className="btn-icon"
            onClick={() => onChangeStepIndex(Math.max(0, clampedIdx - 1))}
            disabled={clampedIdx <= 0 || isExportingVideo}
            title="1つ前のステップ"
          >
            <ChevronLeft size={18} />
          </button>
          <button
            className="btn btn-primary play-main-btn"
            onClick={onTogglePlay}
            disabled={steps.length === 0 || isExportingVideo}
            title="再生 / 一時停止 (Space)"
          >
            {isPlaying ? <Pause size={16} /> : <Play size={16} />}
            <span>{isPlaying ? '一時停止' : '再生'}</span>
          </button>
          <button
            className="btn-icon"
            onClick={() => onChangeStepIndex(Math.min(maxIdx, clampedIdx + 1))}
            disabled={clampedIdx >= maxIdx || isExportingVideo}
            title="次のステップ"
          >
            <ChevronRight size={18} />
          </button>
          <button
            className="btn-icon"
            onClick={() => onChangeStepIndex(maxIdx)}
            disabled={steps.length === 0 || isExportingVideo}
            title="完成までスキップ"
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
          <span>再生速度</span>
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
          <span>未配置パーツの完成ゴーストを表示</span>
        </label>
        {showGhost && (
          <label className="mini-slider">
            <span>ゴースト透明度 ({Math.round((1 - ghostOpacity) * 100)}%)</span>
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
          <span>既設パーツを控えめ表示（新規パーツを強調）</span>
        </label>
        <label className="checkbox-row">
          <input type="checkbox" checked={turntableActive} onChange={onToggleTurntable} />
          <span>ターンテーブル自動回転</span>
        </label>
      </div>

      {/* Current Step Parts List */}
      {currentStep && (
        <div className="panel-section">
          <div className="section-header">
            <h3>このステップの必要パーツ</h3>
            <span className="pill">
              {currentStep.isBaseplate ? '土台準備' : `第 ${currentStep.layerY + 1} 段`}
            </span>
          </div>
          <div className="step-parts-list">
            {currentStep.partsSummary.map((ps, idx) => {
              const col = getNanoColorById(ps.colorId);
              const partName =
                ps.partId === 'bp10x10'
                  ? 'ベースプレート 10×10'
                  : ps.partId === 'bp20x20'
                  ? 'ベースプレート 20×20'
                  : getPartById(ps.partId).nameJa;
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
                    <span>{col.nameJa}</span>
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
          <Film size={14} /> 組立アニメーション動画・説明書出力
        </h3>

        <div className="field-label">
          <span>動画解像度</span>
          <div className="segmented-2">
            <button
              className={videoResolution === '720p' ? 'active' : ''}
              onClick={() => onChangeVideoResolution('720p')}
              disabled={isExportingVideo}
            >
              HD 1280×720
            </button>
            <button
              className={videoResolution === '1080p' ? 'active' : ''}
              onClick={() => onChangeVideoResolution('1080p')}
              disabled={isExportingVideo}
            >
              Full HD 1920×1080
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
              <Square size={14} /> 書き出しを中止
            </button>
          </div>
        ) : (
          <button
            className="btn btn-accent btn-full"
            onClick={onExportVideo}
            disabled={steps.length === 0}
          >
            <Download size={15} />
            <span>組立アニメーション動画を出力 (MP4/WebM)</span>
          </button>
        )}

        <div className="export-secondary-btns">
          <button
            className="btn btn-outline btn-full"
            onClick={onExportHtml}
            disabled={steps.length === 0}
          >
            <FileText size={15} />
            <span>HTML 組立説明書を保存</span>
          </button>
          <button
            className="btn btn-outline btn-full"
            onClick={onExportCsv}
            disabled={steps.length === 0}
          >
            <FileSpreadsheet size={15} />
            <span>必要パーツ一覧 CSV (BOM) 出力</span>
          </button>
        </div>
      </div>
    </div>
  );
};
