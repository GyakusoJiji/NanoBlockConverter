import React from 'react';
import {
  FlipHorizontal2,
  RotateCcw,
  RotateCw,
  Scissors,
  Sliders,
} from 'lucide-react';
import { ImportedMeshData, ModelEditState } from '../core/importers/types';
import { TransformedMesh } from '../core/mesh/meshTransform';
import { LAYER_HEIGHT_MM, STUD_PITCH_MM } from '../core/nanoblock/constants';
import { useI18n } from '../i18n/I18nContext';

interface ModelEditorPanelProps {
  mesh: ImportedMeshData;
  transformedMesh: TransformedMesh | null;
  editState: ModelEditState;
  showWireframe: boolean;
  onChangeEditState: (updater: (prev: ModelEditState) => ModelEditState) => void;
  onResetEditState: () => void;
  onToggleWireframe: () => void;
}

export const ModelEditorPanel: React.FC<ModelEditorPanelProps> = ({
  mesh,
  transformedMesh,
  editState,
  showWireframe,
  onChangeEditState,
  onResetEditState,
  onToggleWireframe,
}) => {
  const { locale, t } = useI18n();
  const estStudX = transformedMesh
    ? Math.max(1, Math.round(transformedMesh.bounds.size[0] / STUD_PITCH_MM))
    : 1;
  const estLayerY = transformedMesh
    ? Math.max(1, Math.round(transformedMesh.bounds.size[1] / LAYER_HEIGHT_MM))
    : 1;
  const estStudZ = transformedMesh
    ? Math.max(1, Math.round(transformedMesh.bounds.size[2] / STUD_PITCH_MM))
    : 1;

  const rotateAxis = (axis: 'rotX' | 'rotY' | 'rotZ', delta: number) => {
    onChangeEditState((prev) => ({
      ...prev,
      [axis]: ((prev[axis] + delta + 360) % 360),
    }));
  };

  const notes = locale === 'en' ? (mesh.metadataNotesEn ?? mesh.metadataNotes) : mesh.metadataNotes;

  return (
    <div className="panel-scroll">
      <div className="panel-section">
        <div className="section-header">
          <h3>{t.modelEditor.infoTitle}</h3>
          <button className="btn-xs" onClick={onResetEditState} title={t.modelEditor.resetTitle}>
            <RotateCcw size={12} /> {t.modelEditor.resetBtn}
          </button>
        </div>
        <div className="info-box">
          <div className="info-row">
            <span>{t.modelEditor.formatTriCount}</span>
            <strong>
              {mesh.sourceFormat.toUpperCase()} /{' '}
              {(transformedMesh?.triangleCount ?? mesh.triangleSlotIndices.length).toLocaleString()}
            </strong>
          </div>
          <div className="info-row">
            <span>{t.modelEditor.estDimensions}</span>
            <strong>{t.modelEditor.estDimensionsValue(estStudX, estStudZ, estLayerY)}</strong>
          </div>
          <div className="info-row">
            <span>{t.modelEditor.finalSizeMm}</span>
            <strong>
              {transformedMesh
                ? `${transformedMesh.bounds.size[0].toFixed(0)} × ${transformedMesh.bounds.size[2].toFixed(0)} × ${transformedMesh.bounds.size[1].toFixed(0)}`
                : '-'}
            </strong>
          </div>
          {notes.map((n, idx) => (
            <div key={idx} className="meta-note">
              {n}
            </div>
          ))}
        </div>
      </div>

      {/* Material / Filament Colors */}
      <div className="panel-section">
        <h3>{t.modelEditor.colorAssignmentTitle}</h3>
        <div className="slot-color-list">
          {mesh.materialSlots.map((slot) => {
            const currentHex =
              editState.slotColorOverrides[slot.slotIndex] ??
              (mesh.sourceFormat === 'stl' && mesh.materialSlots.length === 1 && slot.slotIndex === 0
                ? editState.defaultColorHex
                : slot.colorHex);
            const slotDisplayName = locale === 'en' ? (slot.nameEn ?? slot.name) : slot.name;
            return (
              <label key={slot.slotIndex} className="slot-color-row">
                <input
                  type="color"
                  value={currentHex}
                  onChange={(e) => {
                    const hex = e.target.value.toUpperCase();
                    onChangeEditState((prev) => ({
                      ...prev,
                      defaultColorHex:
                        slot.slotIndex === 0 ? hex : prev.defaultColorHex,
                      slotColorOverrides: {
                        ...prev.slotColorOverrides,
                        [slot.slotIndex]: hex,
                      },
                    }));
                  }}
                />
                <span className="slot-name">{slotDisplayName}</span>
                <span className="slot-hex">{currentHex}</span>
              </label>
            );
          })}
        </div>
      </div>

      {/* Size & Scaling */}
      <div className="panel-section">
        <div className="section-header">
          <h3>
            <Sliders size={14} /> {t.modelEditor.sizeScalingTitle}
          </h3>
          <span className="value-badge">{t.modelEditor.studsUnit(editState.targetStuds)}</span>
        </div>

        <label className="field-label">
          <span>{t.modelEditor.maxLengthStuds}</span>
          <input
            type="range"
            min={8}
            max={40}
            step={1}
            value={editState.targetStuds}
            onChange={(e) =>
              onChangeEditState((p) => ({ ...p, targetStuds: Number(e.target.value) }))
            }
          />
        </label>

        <label className="field-label">
          <span>{t.modelEditor.overallScale(editState.scalePercent)}</span>
          <input
            type="range"
            min={25}
            max={180}
            step={5}
            value={editState.scalePercent}
            onChange={(e) =>
              onChangeEditState((p) => ({ ...p, scalePercent: Number(e.target.value) }))
            }
          />
        </label>

        <div className="axis-scales">
          {(['scaleX', 'scaleY', 'scaleZ'] as const).map((k, i) => (
            <label key={k} className="mini-slider">
              <span>
                {[t.modelEditor.axisWidthX, t.modelEditor.axisHeightY, t.modelEditor.axisDepthZ][i]}:{' '}
                {editState[k].toFixed(2)}×
              </span>
              <input
                type="range"
                min={0.5}
                max={1.8}
                step={0.05}
                value={editState[k]}
                onChange={(e) =>
                  onChangeEditState((p) => ({ ...p, [k]: Number(e.target.value) }))
                }
              />
            </label>
          ))}
        </div>
      </div>

      {/* Orientation & Mirror */}
      <div className="panel-section">
        <h3>{t.modelEditor.orientationTitle}</h3>
        <div className="rotate-grid">
          {([
            ['rotX', t.modelEditor.axisX],
            ['rotY', t.modelEditor.axisY],
            ['rotZ', t.modelEditor.axisZ],
          ] as const).map(([key, label]) => (
            <div key={key} className="rotate-row">
              <span>{label} ({editState[key]}°)</span>
              <div className="btn-group">
                <button className="btn-xs" onClick={() => rotateAxis(key, -90)}>
                  <RotateCcw size={12} /> -90°
                </button>
                <button className="btn-xs" onClick={() => rotateAxis(key, 90)}>
                  <RotateCw size={12} /> +90°
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="toggle-row-3">
          {(['flipX', 'flipY', 'flipZ'] as const).map((fk, i) => (
            <button
              key={fk}
              className={`btn-toggle ${editState[fk] ? 'on' : ''}`}
              onClick={() => onChangeEditState((p) => ({ ...p, [fk]: !p[fk] }))}
            >
              <FlipHorizontal2 size={13} />{' '}
              {[t.modelEditor.flipX, t.modelEditor.flipY, t.modelEditor.flipZ][i]}
            </button>
          ))}
        </div>

        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={editState.autoGround}
            onChange={(e) =>
              onChangeEditState((p) => ({ ...p, autoGround: e.target.checked }))
            }
          />
          <span>{t.modelEditor.autoGround}</span>
        </label>
      </div>

      {/* Simplify & Crop (Collapsible Progressive Disclosure) */}
      <details className="panel-accordion">
        <summary>
          <span className="accordion-title">
            <Scissors size={14} /> {t.modelEditor.simplifyCropTitle}
          </span>
          <button
            type="button"
            className={`btn-xs ${showWireframe ? 'active' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onToggleWireframe();
            }}
          >
            {t.modelEditor.wireframe}
          </button>
        </summary>

        <div className="accordion-body">
          <div className="field-label">
            <span>{t.modelEditor.meshSimplifyLabel}</span>
            <div className="segmented-4">
              {([0, 1, 2, 3] as const).map((lvl) => (
                <button
                  key={lvl}
                  className={editState.simplifyLevel === lvl ? 'active' : ''}
                  onClick={() => onChangeEditState((p) => ({ ...p, simplifyLevel: lvl }))}
                >
                  {t.modelEditor.simplifyLevels[lvl]}
                </button>
              ))}
            </div>
          </div>

          <div className="crop-grid">
            <label className="mini-slider">
              <span>{t.modelEditor.cropMinY(Math.round(editState.crop.minY * 100))}</span>
              <input
                type="range"
                min={0}
                max={0.8}
                step={0.05}
                value={editState.crop.minY}
                onChange={(e) =>
                  onChangeEditState((p) => ({
                    ...p,
                    crop: { ...p.crop, minY: Number(e.target.value) },
                  }))
                }
              />
            </label>
            <label className="mini-slider">
              <span>{t.modelEditor.cropMaxY(Math.round(editState.crop.maxY * 100))}</span>
              <input
                type="range"
                min={0.2}
                max={1}
                step={0.05}
                value={editState.crop.maxY}
                onChange={(e) =>
                  onChangeEditState((p) => ({
                    ...p,
                    crop: { ...p.crop, maxY: Number(e.target.value) },
                  }))
                }
              />
            </label>
          </div>
        </div>
      </details>
    </div>
  );
};
