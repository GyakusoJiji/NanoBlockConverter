import React from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Eye,
  Layers,
  MousePointer,
  Paintbrush,
  Pipette,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Trash2,
  Undo2,
  Wand2,
} from 'lucide-react';
import {
  getPartById,
  NANOBLOCK_PARTS,
  PartCategory,
  Rotation90,
} from '../core/nanoblock/catalog';
import { getNanoColorById, KAWADA_COLORS } from '../core/nanoblock/colors';
import { PlacedBrick } from '../core/solver/types';
import { PartThumbnail } from './PartThumbnail';
import { BrickTool } from './Viewport3D';

interface BrickEditorPanelProps {
  bricks: PlacedBrick[];
  maxLayerY: number;
  sliceY: number | null;
  onChangeSliceY: (y: number | null) => void;
  xrayMode: boolean;
  onToggleXray: () => void;
  tool: BrickTool;
  onChangeTool: (t: BrickTool) => void;
  activePartId: string;
  onChangeActivePartId: (id: string) => void;
  activeColorId: string;
  onChangeActiveColorId: (id: string) => void;
  activeRotation: Rotation90;
  onRotateActive: () => void;
  selectedBrick: PlacedBrick | null;
  onUpdateBrick: (id: string, patch: Partial<PlacedBrick>) => void;
  onMoveSelectedBrick: (dx: number, dy: number, dz: number) => void;
  onDeleteBrick: (id: string) => void;
  onOptimizeCurrentLayer: (layerY: number) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onResetBricks: () => void;
}

const TOOL_BUTTONS: Array<{ id: BrickTool; label: string; icon: React.ReactNode }> = [
  { id: 'select', label: '選択', icon: <MousePointer size={14} /> },
  { id: 'add', label: '追加', icon: <Plus size={14} /> },
  { id: 'paint', label: '色塗り', icon: <Paintbrush size={14} /> },
  { id: 'eyedropper', label: 'スポイト', icon: <Pipette size={14} /> },
  { id: 'delete', label: '削除', icon: <Trash2 size={14} /> },
];

const PART_CATEGORIES: Array<{ key: PartCategory; label: string }> = [
  { key: 'basic', label: '基本' },
  { key: 'corner', label: 'L字' },
  { key: 'round', label: '丸' },
  { key: 'slope', label: '斜め' },
  { key: 'flat', label: 'フラット' },
  { key: 'special', label: 'ニコイチ' },
];

export const BrickEditorPanel: React.FC<BrickEditorPanelProps> = ({
  maxLayerY,
  sliceY,
  onChangeSliceY,
  xrayMode,
  onToggleXray,
  tool,
  onChangeTool,
  activePartId,
  onChangeActivePartId,
  activeColorId,
  onChangeActiveColorId,
  activeRotation,
  onRotateActive,
  selectedBrick,
  onUpdateBrick,
  onMoveSelectedBrick,
  onDeleteBrick,
  onOptimizeCurrentLayer,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onResetBricks,
}) => {
  const [partCat, setPartCat] = React.useState<PartCategory>('basic');
  const activeColor = getNanoColorById(activeColorId);
  const filteredParts = NANOBLOCK_PARTS.filter((p) => p.category === partCat);
  const effectiveSlice = sliceY ?? maxLayerY;

  return (
    <div className="panel-scroll">
      {/* History & Mode Toolbar */}
      <div className="panel-section">
        <div className="section-header">
          <h3>編集ツール</h3>
          <div className="btn-group">
            <button className="btn-xs" onClick={onUndo} disabled={!canUndo} title="元に戻す (Ctrl+Z)">
              <Undo2 size={13} />
            </button>
            <button className="btn-xs" onClick={onRedo} disabled={!canRedo} title="やり直す (Ctrl+Y)">
              <Redo2 size={13} />
            </button>
            <button className="btn-xs" onClick={onResetBricks} title="変換直後に戻す">
              <RotateCcw size={13} />
            </button>
          </div>
        </div>

        <div className="tool-grid-5">
          {TOOL_BUTTONS.map((tb) => (
            <button
              key={tb.id}
              className={`tool-btn ${tool === tb.id ? 'active' : ''}`}
              onClick={() => onChangeTool(tb.id)}
            >
              {tb.icon}
              <span>{tb.label}</span>
            </button>
          ))}
        </div>

        {tool === 'add' && (
          <div className="hint-banner">
            緑ゴースト＝配置可能 ／ 赤＝重なり・支えなし。<strong>Rキー</strong>で回転 ({activeRotation * 90}°)
          </div>
        )}
      </div>

      {/* Selected Brick Inspector */}
      {selectedBrick && (
        <div className="panel-section highlight-card">
          <div className="section-header">
            <h3>選択中のブロック</h3>
            <button
              className="btn-xs btn-danger-xs"
              onClick={() => onDeleteBrick(selectedBrick.id)}
            >
              <Trash2 size={12} /> 削除
            </button>
          </div>
          <div className="selected-summary">
            <PartThumbnail
              partId={selectedBrick.partId}
              colorHex={getNanoColorById(selectedBrick.colorId).hex}
              translucent={getNanoColorById(selectedBrick.colorId).translucent}
              size={38}
            />
            <div>
              <strong>{getPartById(selectedBrick.partId).nameJa}</strong>
              <div className="muted-sm">
                位置 ({selectedBrick.x}, {selectedBrick.y + 1}段, {selectedBrick.z}) ・ 回転{' '}
                {selectedBrick.rotation * 90}°
              </div>
            </div>
          </div>

          <div className="selected-controls">
            <button
              className="btn-xs"
              onClick={() =>
                onUpdateBrick(selectedBrick.id, {
                  rotation: (((selectedBrick.rotation + 1) % 4) as Rotation90),
                })
              }
            >
              <RotateCw size={12} /> 90°回転
            </button>
            <button
              className="btn-xs"
              onClick={() => onUpdateBrick(selectedBrick.id, { colorId: activeColorId })}
            >
              <Paintbrush size={12} /> 選択色に変更
            </button>
            <button
              className="btn-xs"
              onClick={() => onUpdateBrick(selectedBrick.id, { partId: activePartId })}
            >
              形状置換
            </button>
          </div>

          <div className="nudge-pad">
            <span className="muted-sm">位置微調整:</span>
            <button className="btn-xs" onClick={() => onMoveSelectedBrick(-1, 0, 0)} title="-X">
              <ArrowLeft size={12} />
            </button>
            <button className="btn-xs" onClick={() => onMoveSelectedBrick(1, 0, 0)} title="+X">
              <ArrowRight size={12} />
            </button>
            <button className="btn-xs" onClick={() => onMoveSelectedBrick(0, 0, -1)} title="-Z">
              <ArrowUp size={12} />
            </button>
            <button className="btn-xs" onClick={() => onMoveSelectedBrick(0, 0, 1)} title="+Z">
              <ArrowDown size={12} />
            </button>
          </div>
        </div>
      )}

      {/* Active Part Selector */}
      <div className="panel-section">
        <div className="section-header">
          <h3>パーツ選択</h3>
          <button className="btn-xs" onClick={onRotateActive} title="配置向きを90°回転 (R)">
            <RotateCw size={12} /> {activeRotation * 90}°
          </button>
        </div>

        <div className="cat-tabs">
          {PART_CATEGORIES.map((c) => (
            <button
              key={c.key}
              className={partCat === c.key ? 'active' : ''}
              onClick={() => setPartCat(c.key)}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="part-picker-grid">
          {filteredParts.map((part) => (
            <button
              key={part.id}
              className={`part-chip ${activePartId === part.id ? 'active' : ''}`}
              onClick={() => onChangeActivePartId(part.id)}
              title={part.descriptionJa}
            >
              <PartThumbnail
                partId={part.id}
                colorHex={activeColor.hex}
                translucent={activeColor.translucent}
                size={32}
              />
              <span>{part.codeName}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Color Swatch Selector */}
      <div className="panel-section">
        <div className="section-header">
          <h3>ブロックカラー</h3>
          <span className="muted-sm">{activeColor.nameJa}</span>
        </div>
        <div className="color-swatch-grid">
          {KAWADA_COLORS.map((c) => (
            <button
              key={c.id}
              className={`swatch-btn ${activeColorId === c.id ? 'active' : ''} ${
                c.translucent ? 'translucent' : ''
              }`}
              style={{ background: c.hex }}
              title={`${c.nameJa} (${c.nameEn})`}
              onClick={() => onChangeActiveColorId(c.id)}
            />
          ))}
        </div>
      </div>

      {/* Layer Slicer & Diagnostics */}
      <div className="panel-section">
        <div className="section-header">
          <h3>
            <Layers size={14} /> 段スライサー・X線診断
          </h3>
          <button
            className={`btn-xs ${xrayMode ? 'active' : ''}`}
            onClick={onToggleXray}
            title="宙浮き・片持ち・弱接合を色分け可視化"
          >
            <Eye size={12} /> X線診断
          </button>
        </div>

        <label className="field-label">
          <span>
            表示段: {sliceY === null ? `全段 (1〜${maxLayerY + 1}段)` : `1〜${sliceY + 1}段`}
          </span>
          <div className="slice-row">
            <input
              type="range"
              min={0}
              max={Math.max(0, maxLayerY)}
              value={effectiveSlice}
              onChange={(e) => onChangeSliceY(Number(e.target.value))}
            />
            {sliceY !== null && (
              <button className="btn-xs" onClick={() => onChangeSliceY(null)}>
                全表示
              </button>
            )}
          </div>
        </label>

        <button
          className="btn btn-outline btn-full"
          onClick={() => onOptimizeCurrentLayer(effectiveSlice)}
        >
          <Wand2 size={14} />
          <span>第 {effectiveSlice + 1} 段の1×1を自動統合</span>
        </button>
      </div>
    </div>
  );
};
