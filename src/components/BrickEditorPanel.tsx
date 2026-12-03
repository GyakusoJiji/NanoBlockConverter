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
  NANOBLOCK_PARTS,
  PartCategory,
  Rotation90,
} from '../core/nanoblock/catalog';
import { getNanoColorById, KAWADA_COLORS } from '../core/nanoblock/colors';
import { PlacedBrick } from '../core/solver/types';
import { useI18n } from '../i18n/I18nContext';
import { getPartCodeName, getPartDescription, getPartName } from '../i18n/translations';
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
  const { locale, t } = useI18n();
  const [partCat, setPartCat] = React.useState<PartCategory>('basic');
  const activeColor = getNanoColorById(activeColorId);
  const filteredParts = NANOBLOCK_PARTS.filter((p) => p.category === partCat);
  const effectiveSlice = sliceY ?? maxLayerY;

  const toolButtons: Array<{ id: BrickTool; label: string; icon: React.ReactNode }> = [
    { id: 'select', label: t.brickEditor.toolSelect, icon: <MousePointer size={14} /> },
    { id: 'add', label: t.brickEditor.toolAdd, icon: <Plus size={14} /> },
    { id: 'paint', label: t.brickEditor.toolPaint, icon: <Paintbrush size={14} /> },
    { id: 'eyedropper', label: t.brickEditor.toolEyedropper, icon: <Pipette size={14} /> },
    { id: 'delete', label: t.brickEditor.toolDelete, icon: <Trash2 size={14} /> },
  ];

  const partCategories: Array<{ key: PartCategory; label: string }> = [
    { key: 'basic', label: t.brickEditor.catBasic },
    { key: 'corner', label: t.brickEditor.catCorner },
    { key: 'round', label: t.brickEditor.catRound },
    { key: 'slope', label: t.brickEditor.catSlope },
    { key: 'flat', label: t.brickEditor.catFlat },
    { key: 'special', label: t.brickEditor.catSpecial },
  ];

  return (
    <div className="panel-scroll">
      {/* History & Mode Toolbar */}
      <div className="panel-section">
        <div className="section-header">
          <h3>{t.brickEditor.toolsTitle}</h3>
          <div className="btn-group">
            <button className="btn-xs" onClick={onUndo} disabled={!canUndo} title={t.brickEditor.undoTitle}>
              <Undo2 size={13} />
            </button>
            <button className="btn-xs" onClick={onRedo} disabled={!canRedo} title={t.brickEditor.redoTitle}>
              <Redo2 size={13} />
            </button>
            <button className="btn-xs" onClick={onResetBricks} title={t.brickEditor.resetTitle}>
              <RotateCcw size={13} />
            </button>
          </div>
        </div>

        <div className="tool-grid-5">
          {toolButtons.map((tb) => (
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
            {t.brickEditor.addHintBefore}
            <strong>{t.brickEditor.addHintKey}</strong>
            {t.brickEditor.addHintAfter(activeRotation * 90)}
          </div>
        )}
      </div>

      {/* Selected Brick Inspector */}
      {selectedBrick && (
        <div className="panel-section highlight-card">
          <div className="section-header">
            <h3>{t.brickEditor.selectedBrickTitle}</h3>
            <button
              className="btn-xs btn-danger-xs"
              onClick={() => onDeleteBrick(selectedBrick.id)}
            >
              <Trash2 size={12} /> {t.brickEditor.deleteBtn}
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
              <strong>{getPartName(selectedBrick.partId, locale)}</strong>
              <div className="muted-sm">
                {t.brickEditor.selectedMeta(
                  selectedBrick.x,
                  selectedBrick.y + 1,
                  selectedBrick.z,
                  selectedBrick.rotation * 90
                )}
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
              <RotateCw size={12} /> {t.brickEditor.rotate90}
            </button>
            <button
              className="btn-xs"
              onClick={() => onUpdateBrick(selectedBrick.id, { colorId: activeColorId })}
            >
              <Paintbrush size={12} /> {t.brickEditor.applyColor}
            </button>
            <button
              className="btn-xs"
              onClick={() => onUpdateBrick(selectedBrick.id, { partId: activePartId })}
            >
              {t.brickEditor.replacePart}
            </button>
          </div>

          <div className="nudge-pad">
            <span className="muted-sm">{t.brickEditor.nudgeLabel}</span>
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
          <h3>{t.brickEditor.partSelectorTitle}</h3>
          <button className="btn-xs" onClick={onRotateActive} title={t.brickEditor.rotateActiveTitle}>
            <RotateCw size={12} /> {activeRotation * 90}°
          </button>
        </div>

        <div className="cat-tabs">
          {partCategories.map((c) => (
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
              title={getPartDescription(part, locale)}
            >
              <PartThumbnail
                partId={part.id}
                colorHex={activeColor.hex}
                translucent={activeColor.translucent}
                size={32}
              />
              <span>{getPartCodeName(part, locale)}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Color Swatch Selector */}
      <div className="panel-section">
        <div className="section-header">
          <h3>{t.brickEditor.blockColorTitle}</h3>
          <span className="muted-sm">
            {locale === 'en' ? activeColor.nameEn : activeColor.nameJa}
          </span>
        </div>
        <div className="color-swatch-grid">
          {KAWADA_COLORS.map((c) => (
            <button
              key={c.id}
              className={`swatch-btn ${activeColorId === c.id ? 'active' : ''} ${
                c.translucent ? 'translucent' : ''
              }`}
              style={{ background: c.hex }}
              title={locale === 'en' ? `${c.nameEn} (${c.nameJa})` : `${c.nameJa} (${c.nameEn})`}
              onClick={() => onChangeActiveColorId(c.id)}
            />
          ))}
        </div>
      </div>

      {/* Layer Slicer & Diagnostics */}
      <div className="panel-section">
        <div className="section-header">
          <h3>
            <Layers size={14} /> {t.brickEditor.slicerTitle}
          </h3>
          <button
            className={`btn-xs ${xrayMode ? 'active' : ''}`}
            onClick={onToggleXray}
            title={t.brickEditor.xrayTitle}
          >
            <Eye size={12} /> {t.brickEditor.xrayBtn}
          </button>
        </div>

        <label className="field-label">
          <span>
            {sliceY === null
              ? t.brickEditor.visibleLayersAll(maxLayerY + 1)
              : t.brickEditor.visibleLayersSlice(sliceY + 1)}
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
                {t.brickEditor.showAllLayers}
              </button>
            )}
          </div>
        </label>

        <button
          className="btn btn-outline btn-full"
          onClick={() => onOptimizeCurrentLayer(effectiveSlice)}
        >
          <Wand2 size={14} />
          <span>{t.brickEditor.optimizeLayerBtn(effectiveSlice + 1)}</span>
        </button>
      </div>
    </div>
  );
};
