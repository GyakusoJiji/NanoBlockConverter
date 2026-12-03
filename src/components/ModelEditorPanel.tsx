import React from 'react';
import {
  ArrowRight,
  FlipHorizontal2,
  RotateCcw,
  RotateCw,
  Scissors,
  Sliders,
} from 'lucide-react';
import { ImportedMeshData, ModelEditState } from '../core/importers/types';
import { TransformedMesh } from '../core/mesh/meshTransform';
import { LAYER_HEIGHT_MM, STUD_PITCH_MM } from '../core/nanoblock/constants';

interface ModelEditorPanelProps {
  mesh: ImportedMeshData;
  transformedMesh: TransformedMesh | null;
  editState: ModelEditState;
  showWireframe: boolean;
  onChangeEditState: (updater: (prev: ModelEditState) => ModelEditState) => void;
  onResetEditState: () => void;
  onToggleWireframe: () => void;
  onGoToConvert: () => void;
}

export const ModelEditorPanel: React.FC<ModelEditorPanelProps> = ({
  mesh,
  transformedMesh,
  editState,
  showWireframe,
  onChangeEditState,
  onResetEditState,
  onToggleWireframe,
  onGoToConvert,
}) => {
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

  return (
    <div className="panel-scroll">
      <div className="panel-section">
        <div className="section-header">
          <h3>読み込んだモデル情報</h3>
          <button className="btn-xs" onClick={onResetEditState} title="モデル編集をリセット">
            <RotateCcw size={12} /> リセット
          </button>
        </div>
        <div className="info-box">
          <div className="info-row">
            <span>形式 / 三角形数</span>
            <strong>
              {mesh.sourceFormat.toUpperCase()} /{' '}
              {(transformedMesh?.triangleCount ?? mesh.triangleSlotIndices.length).toLocaleString()}
            </strong>
          </div>
          <div className="info-row">
            <span>想定ブロック規模</span>
            <strong>
              {estStudX}×{estStudZ}ポッチ・{estLayerY}段
            </strong>
          </div>
          <div className="info-row">
            <span>仕上がり実寸 (mm)</span>
            <strong>
              {transformedMesh
                ? `${transformedMesh.bounds.size[0].toFixed(0)} × ${transformedMesh.bounds.size[2].toFixed(0)} × ${transformedMesh.bounds.size[1].toFixed(0)}`
                : '-'}
            </strong>
          </div>
          {mesh.metadataNotes.map((n, idx) => (
            <div key={idx} className="meta-note">
              {n}
            </div>
          ))}
        </div>
      </div>

      {/* Material / Filament Colors */}
      <div className="panel-section">
        <h3>カラー / フィラメント割り当て</h3>
        <div className="slot-color-list">
          {mesh.materialSlots.map((slot) => {
            const currentHex =
              editState.slotColorOverrides[slot.slotIndex] ??
              (mesh.sourceFormat === 'stl' && mesh.materialSlots.length === 1 && slot.slotIndex === 0
                ? editState.defaultColorHex
                : slot.colorHex);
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
                <span className="slot-name">{slot.name}</span>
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
            <Sliders size={14} /> サイズ・縮小変更
          </h3>
          <span className="value-badge">{editState.targetStuds} ポッチ</span>
        </div>

        <label className="field-label">
          <span>最大長（ポッチ数）</span>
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
          <span>全体縮小・拡大倍率 ({editState.scalePercent}%)</span>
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
                {['幅 X', '高 Y', '奥 Z'][i]}: {editState[k].toFixed(2)}×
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
        <h3>向き・回転・反転</h3>
        <div className="rotate-grid">
          {([
            ['rotX', 'X軸'],
            ['rotY', 'Y軸'],
            ['rotZ', 'Z軸'],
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
              <FlipHorizontal2 size={13} /> {['X反転', 'Y反転', 'Z反転'][i]}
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
          <span>底面を床に自動接地 (Min Y = 0)</span>
        </label>
      </div>

      {/* Simplify & Crop */}
      <div className="panel-section">
        <div className="section-header">
          <h3>
            <Scissors size={14} /> モデル簡素化・トリミング
          </h3>
          <button
            className={`btn-xs ${showWireframe ? 'active' : ''}`}
            onClick={onToggleWireframe}
          >
            ワイヤー枠
          </button>
        </div>

        <div className="field-label">
          <span>メッシュ簡素化（頂点クラスタリング）</span>
          <div className="segmented-4">
            {([0, 1, 2, 3] as const).map((lvl) => (
              <button
                key={lvl}
                className={editState.simplifyLevel === lvl ? 'active' : ''}
                onClick={() => onChangeEditState((p) => ({ ...p, simplifyLevel: lvl }))}
              >
                {['なし', '弱', '中', '強'][lvl]}
              </button>
            ))}
          </div>
        </div>

        <div className="crop-grid">
          <label className="mini-slider">
            <span>下カット (Y min {Math.round(editState.crop.minY * 100)}%)</span>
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
            <span>上カット (Y max {Math.round(editState.crop.maxY * 100)}%)</span>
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

      <div className="panel-footer">
        <button className="btn btn-primary btn-full" onClick={onGoToConvert}>
          <span>ナノブロックへ変換を実行</span>
          <ArrowRight size={16} />
        </button>
      </div>
    </div>
  );
};
