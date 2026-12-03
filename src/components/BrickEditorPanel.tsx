import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  ClipboardCopy,
  Copy,
  Eye,
  Layers,
  MousePointer,
  Paintbrush,
  Pipette,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Scissors,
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
import { BrickClipboardData, getQuickVariantPartIds } from '../core/solver/brickEditorOps';
import { PlacedBrick } from '../core/solver/types';
import { useI18n } from '../i18n/I18nContext';
import { getPartCodeName, getPartDescription, getPartName } from '../i18n/translations';
import { PartThumbnail } from './PartThumbnail';
import { BrickTool, DraggingPartPayload } from './Viewport3D';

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
  autoReplaceInterference: boolean;
  onToggleAutoReplace: () => void;
  collisionCount: number;
  copiedBrick: BrickClipboardData | null;
  selectedBrick: PlacedBrick | null;
  onUpdateBrick: (id: string, patch: Partial<PlacedBrick>) => void;
  onMoveSelectedBrick: (dx: number, dy: number, dz: number) => void;
  onDeleteBrick: (id: string) => void;
  onCopySelectedBrick: () => void;
  onPasteBrick: () => void;
  onPlaceCopiedBrick: () => void;
  onStartDragPart: (payload: DraggingPartPayload) => void;
  onEndDragPart: () => void;
  onDuplicateSelectedBrick: () => void;
  onSplitSelectedBrick: () => void;
  onResolveAllCollisions: () => void;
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
  autoReplaceInterference,
  onToggleAutoReplace,
  collisionCount,
  copiedBrick,
  selectedBrick,
  onUpdateBrick,
  onMoveSelectedBrick,
  onDeleteBrick,
  onCopySelectedBrick,
  onPasteBrick,
  onPlaceCopiedBrick,
  onStartDragPart,
  onEndDragPart,
  onDuplicateSelectedBrick,
  onSplitSelectedBrick,
  onResolveAllCollisions,
  onOptimizeCurrentLayer,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onResetBricks,
}) => {
  const { locale, t } = useI18n();
  const [partCat, setPartCat] = useState<PartCategory>('basic');
  const [inspectorTab, setInspectorTab] = useState<'shape' | 'color'>('shape');

  // Auto-sync the category tab when user selects a different brick
  useEffect(() => {
    if (selectedBrick) {
      setPartCat(getPartById(selectedBrick.partId).category);
    }
  }, [selectedBrick?.id]);

  const activeColor = getNanoColorById(activeColorId);
  const activePart = getPartById(activePartId);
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

  const startDrag = (e: React.DragEvent, payload: DraggingPartPayload) => {
    e.dataTransfer.effectAllowed = 'copy';
    e.dataTransfer.setData('application/x-nanoblock-part', JSON.stringify(payload));
    onStartDragPart(payload);
  };

  const renderShapePicker = (
    highlightedPartId: string,
    previewColorId: string,
    previewColorHex: string,
    previewTranslucent: boolean,
    onSelectPart: (partId: string) => void
  ) => (
    <div className="picker-body">
      <div className="drag-hint">{t.brickEditor.dragToPlaceHint}</div>
      <div className="cat-tabs">
        {partCategories.map((c) => (
          <button
            key={c.key}
            type="button"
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
            type="button"
            draggable
            onDragStart={(e) =>
              startDrag(e, {
                partId: part.id,
                colorId: previewColorId,
                rotation: activeRotation,
              })
            }
            onDragEnd={onEndDragPart}
            className={`part-chip ${highlightedPartId === part.id ? 'active' : ''}`}
            onClick={() => onSelectPart(part.id)}
            title={getPartDescription(part, locale)}
          >
            <PartThumbnail
              partId={part.id}
              colorHex={previewColorHex}
              translucent={previewTranslucent}
              size={30}
            />
            <span>{getPartCodeName(part, locale)}</span>
          </button>
        ))}
      </div>
    </div>
  );

  const renderColorPicker = (
    highlightedColorId: string,
    onSelectColor: (colorId: string) => void
  ) => {
    const currentCol = getNanoColorById(highlightedColorId);
    return (
      <div className="picker-body">
        <div className="color-selected-row">
          <span
            className={`mini-dot ${currentCol.translucent ? 'translucent' : ''}`}
            style={{ background: currentCol.hex }}
          />
          <strong>{locale === 'en' ? currentCol.nameEn : currentCol.nameJa}</strong>
          <span className="muted-sm">{currentCol.hex}</span>
        </div>
        <div className="color-swatch-grid">
          {KAWADA_COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`swatch-btn ${highlightedColorId === c.id ? 'active' : ''} ${
                c.translucent ? 'translucent' : ''
              }`}
              style={{ background: c.hex }}
              title={locale === 'en' ? `${c.nameEn} (${c.nameJa})` : `${c.nameJa} (${c.nameEn})`}
              onClick={() => onSelectColor(c.id)}
            />
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="brick-editor-layout">
      {/* Zone 1: Pinned Top Toolbar */}
      <div className="brick-editor-top">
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
              type="button"
              className={`tool-btn ${tool === tb.id ? 'active' : ''}`}
              onClick={() => onChangeTool(tb.id)}
            >
              {tb.icon}
              <span>{tb.label}</span>
            </button>
          ))}
        </div>

        <label className="checkbox-row compact-check">
          <input
            type="checkbox"
            checked={autoReplaceInterference}
            onChange={onToggleAutoReplace}
          />
          <span>{t.brickEditor.autoReplaceLabel}</span>
        </label>

        {collisionCount > 0 && (
          <button
            type="button"
            className="btn btn-warn-outline btn-full"
            onClick={onResolveAllCollisions}
          >
            <AlertTriangle size={14} />
            <span>{t.brickEditor.resolveCollisionsBtn(collisionCount)}</span>
          </button>
        )}

        {copiedBrick && (() => {
          const cbColor = getNanoColorById(copiedBrick.colorId);
          return (
            <div
              className="clipboard-bar"
              draggable
              onDragStart={(e) =>
                startDrag(e, {
                  partId: copiedBrick.partId,
                  colorId: copiedBrick.colorId,
                  rotation: copiedBrick.rotation,
                })
              }
              onDragEnd={onEndDragPart}
              title={t.brickEditor.dragToPlaceHint}
            >
              <PartThumbnail
                partId={copiedBrick.partId}
                colorHex={cbColor.hex}
                translucent={cbColor.translucent}
                size={24}
              />
              <div className="clipboard-text">
                <span className="muted-sm">{t.brickEditor.clipboardLabel}</span>
                <strong>{getPartCodeName(getPartById(copiedBrick.partId), locale)}</strong>
              </div>
              <button
                type="button"
                className="btn-xs"
                onClick={onPasteBrick}
                title={t.brickEditor.pasteTitle}
              >
                <ClipboardCheck size={12} /> {t.brickEditor.pasteBtn}
              </button>
              <button
                type="button"
                className="btn-xs"
                onClick={onPlaceCopiedBrick}
                title={t.brickEditor.placePasteTitle}
              >
                <Plus size={12} /> {t.brickEditor.placePasteBtn}
              </button>
            </div>
          );
        })()}
      </div>

      {/* Zone 2: Context-Aware Middle Workspace */}
      <div className="brick-editor-body">
        {tool === 'select' && !selectedBrick && (
          <>
            <div className="empty-tool-card">
              <MousePointer size={22} className="empty-tool-icon" />
              <strong>{t.brickEditor.selectEmptyTitle}</strong>
              <p>{t.brickEditor.selectEmptyDesc}</p>
              <div className="shortcut-row">
                <span className="shortcut-chip">{t.brickEditor.shortcutCopyPaste}</span>
                <span className="shortcut-chip">{t.brickEditor.shortcutRotate}</span>
                <span className="shortcut-chip">{t.brickEditor.shortcutDelete}</span>
                <span className="shortcut-chip">{t.brickEditor.shortcutUndo}</span>
              </div>
            </div>

            <div className="panel-section">
              <div className="inspector-tabs">
                <button
                  type="button"
                  className={inspectorTab === 'shape' ? 'active' : ''}
                  onClick={() => setInspectorTab('shape')}
                >
                  {t.brickEditor.tabShape}
                </button>
                <button
                  type="button"
                  className={inspectorTab === 'color' ? 'active' : ''}
                  onClick={() => setInspectorTab('color')}
                >
                  {t.brickEditor.tabColor}
                </button>
              </div>
              {inspectorTab === 'shape'
                ? renderShapePicker(
                    activePartId,
                    activeColorId,
                    activeColor.hex,
                    activeColor.translucent,
                    (pid) => onChangeActivePartId(pid)
                  )
                : renderColorPicker(activeColorId, (cid) => onChangeActiveColorId(cid))}
            </div>
          </>
        )}

        {tool === 'select' && selectedBrick && (() => {
          const selectedPart = getPartById(selectedBrick.partId);
          const selectedColor = getNanoColorById(selectedBrick.colorId);
          const quickVariants = getQuickVariantPartIds(selectedBrick.partId);
          const canSplit = selectedPart.cells.length > 1;
          return (
            <>
              <div className="panel-section highlight-card">
                <div className="selected-summary">
                  <PartThumbnail
                    partId={selectedBrick.partId}
                    colorHex={selectedColor.hex}
                    translucent={selectedColor.translucent}
                    size={38}
                  />
                  <div className="selected-summary-text">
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
                  <button
                    type="button"
                    className="btn-xs btn-danger-xs"
                    onClick={() => onDeleteBrick(selectedBrick.id)}
                    title={t.brickEditor.deleteBtn}
                  >
                    <Trash2 size={12} />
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
                  <span className="nudge-sep" />
                  <button
                    className="btn-xs"
                    onClick={() => onMoveSelectedBrick(0, -1, 0)}
                    disabled={selectedBrick.y <= 0}
                    title={t.brickEditor.nudgeDownY}
                  >
                    <ChevronDown size={12} />
                  </button>
                  <button
                    className="btn-xs"
                    onClick={() => onMoveSelectedBrick(0, 1, 0)}
                    title={t.brickEditor.nudgeUpY}
                  >
                    <ChevronUp size={12} />
                  </button>
                </div>

                <div className="selected-controls">
                  <button
                    className="btn-xs"
                    onClick={onCopySelectedBrick}
                    title={t.brickEditor.copyTitle}
                  >
                    <ClipboardCopy size={12} /> {t.brickEditor.copyBtn}
                  </button>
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
                  <button className="btn-xs" onClick={onDuplicateSelectedBrick}>
                    <Copy size={12} /> {t.brickEditor.duplicateBtn}
                  </button>
                  <button
                    className="btn-xs"
                    onClick={onSplitSelectedBrick}
                    disabled={!canSplit}
                  >
                    <Scissors size={12} /> {t.brickEditor.splitBtn}
                  </button>
                </div>

                {quickVariants.length > 1 && (
                  <div className="quick-variants-row">
                    <span className="muted-sm">{t.brickEditor.quickVariantsLabel}</span>
                    {quickVariants.map((vid) => {
                      const vp = getPartById(vid);
                      return (
                        <button
                          key={vid}
                          type="button"
                          className={`variant-chip ${selectedBrick.partId === vid ? 'active' : ''}`}
                          onClick={() => onUpdateBrick(selectedBrick.id, { partId: vid })}
                          title={getPartName(vid, locale)}
                        >
                          {getPartCodeName(vp, locale)}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="panel-section">
                <div className="inspector-tabs">
                  <button
                    type="button"
                    className={inspectorTab === 'shape' ? 'active' : ''}
                    onClick={() => setInspectorTab('shape')}
                  >
                    {t.brickEditor.tabShape}
                  </button>
                  <button
                    type="button"
                    className={inspectorTab === 'color' ? 'active' : ''}
                    onClick={() => setInspectorTab('color')}
                  >
                    {t.brickEditor.tabColor}
                  </button>
                </div>

                {inspectorTab === 'shape'
                  ? renderShapePicker(
                      selectedBrick.partId,
                      selectedBrick.colorId,
                      selectedColor.hex,
                      selectedColor.translucent,
                      (pid) => onChangeActivePartId(pid)
                    )
                  : renderColorPicker(selectedBrick.colorId, (cid) => onChangeActiveColorId(cid))}
              </div>
            </>
          );
        })()}

        {tool === 'add' && (
          <>
            <div className="panel-section">
              <div className="armed-strip">
                <PartThumbnail
                  partId={activePartId}
                  colorHex={activeColor.hex}
                  translucent={activeColor.translucent}
                  size={34}
                />
                <div className="selected-summary-text">
                  <div className="muted-sm">{t.brickEditor.armedPartLabel}</div>
                  <strong>
                    {locale === 'en' ? activePart.nameEn : activePart.nameJa}
                  </strong>
                </div>
                <button
                  type="button"
                  className="btn-xs"
                  onClick={onRotateActive}
                  title={t.brickEditor.rotateActiveTitle}
                >
                  <RotateCw size={12} /> {activeRotation * 90}°
                </button>
              </div>
              <div className="hint-banner">
                {autoReplaceInterference
                  ? t.brickEditor.addHintAutoReplaceBefore
                  : t.brickEditor.addHintBefore}
                <strong>{t.brickEditor.addHintKey}</strong>
                {autoReplaceInterference
                  ? t.brickEditor.addHintAutoReplaceAfter(activeRotation * 90)
                  : t.brickEditor.addHintAfter(activeRotation * 90)}
              </div>
            </div>

            <div className="panel-section">
              <div className="inspector-tabs">
                <button
                  type="button"
                  className={inspectorTab === 'shape' ? 'active' : ''}
                  onClick={() => setInspectorTab('shape')}
                >
                  {t.brickEditor.tabShape}
                </button>
                <button
                  type="button"
                  className={inspectorTab === 'color' ? 'active' : ''}
                  onClick={() => setInspectorTab('color')}
                >
                  {t.brickEditor.tabColor}
                </button>
              </div>

              {inspectorTab === 'shape'
                ? renderShapePicker(
                    activePartId,
                    activeColorId,
                    activeColor.hex,
                    activeColor.translucent,
                    (pid) => onChangeActivePartId(pid)
                  )
                : renderColorPicker(activeColorId, (cid) => onChangeActiveColorId(cid))}
            </div>
          </>
        )}

        {tool === 'paint' && (
          <div className="panel-section">
            <div className="section-header">
              <h3>{t.brickEditor.blockColorTitle}</h3>
              <span className="live-badge">{t.brickEditor.liveSelectColorHint}</span>
            </div>
            {renderColorPicker(activeColorId, (cid) => onChangeActiveColorId(cid))}
          </div>
        )}

        {tool === 'eyedropper' && (
          <div className="empty-tool-card">
            <Pipette size={22} className="empty-tool-icon" />
            <strong>{t.brickEditor.toolEyedropper}</strong>
            <p>{t.brickEditor.eyedropperDesc}</p>
          </div>
        )}

        {tool === 'delete' && (
          <div className="empty-tool-card">
            <Trash2 size={22} className="empty-tool-icon danger" />
            <strong>{t.brickEditor.toolDelete}</strong>
            <p>{t.brickEditor.deleteDesc}</p>
          </div>
        )}
      </div>

      {/* Zone 3: Pinned Bottom Layer Slicer & Diagnostics */}
      <div className="brick-editor-footer">
        <div className="section-header">
          <span className="slicer-label">
            <Layers size={13} />
            {sliceY === null
              ? t.brickEditor.visibleLayersAll(maxLayerY + 1)
              : t.brickEditor.visibleLayersSlice(sliceY + 1)}
          </span>
          {sliceY !== null && (
            <button type="button" className="btn-xs" onClick={() => onChangeSliceY(null)}>
              {t.brickEditor.showAllLayers}
            </button>
          )}
        </div>
        <input
          type="range"
          min={0}
          max={Math.max(0, maxLayerY)}
          value={effectiveSlice}
          onChange={(e) => onChangeSliceY(Number(e.target.value))}
        />
        <div className="btn-row-2">
          <button
            type="button"
            className={`btn-xs btn-footer-action ${xrayMode ? 'active' : ''}`}
            onClick={onToggleXray}
            title={t.brickEditor.xrayTitle}
          >
            <Eye size={12} />
            <span>{t.brickEditor.xrayBtn}</span>
          </button>
          <button
            type="button"
            className="btn-xs btn-footer-action"
            onClick={() => onOptimizeCurrentLayer(effectiveSlice)}
          >
            <Wand2 size={12} />
            <span>{t.brickEditor.optimizeLayerShort(effectiveSlice + 1)}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
