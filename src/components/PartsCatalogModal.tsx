import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { NANOBLOCK_PARTS, PartCategory } from '../core/nanoblock/catalog';
import { KAWADA_COLORS } from '../core/nanoblock/colors';
import {
  LAYER_HEIGHT_MM,
  STUD_DIAMETER_MM,
  STUD_HEIGHT_MM,
  STUD_PITCH_MM,
  TOTAL_BRICK_HEIGHT_MM,
} from '../core/nanoblock/constants';
import { PartThumbnail } from './PartThumbnail';

interface PartsCatalogModalProps {
  open: boolean;
  onClose: () => void;
}

const CATEGORY_LABELS: Array<{ key: PartCategory; label: string }> = [
  { key: 'basic', label: '基本ブロック (Basic)' },
  { key: 'corner', label: 'コーナー (L字)' },
  { key: 'round', label: '丸・円柱 (Round)' },
  { key: 'slope', label: 'スロープ (傾斜)' },
  { key: 'flat', label: 'フラット (ポッチなし仕上げ)' },
  { key: 'special', label: '特殊パーツ (ニコイチ)' },
];

export const PartsCatalogModal: React.FC<PartsCatalogModalProps> = ({ open, onClose }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>カワダ ナノブロック公式規格＆対応パーツ図鑑</h2>
            <p className="muted-sm">
              基本ピッチ {STUD_PITCH_MM}×{STUD_PITCH_MM} mm ／ 本体積み上げ高さ {LAYER_HEIGHT_MM} mm ／
              ポッチ径 φ{STUD_DIAMETER_MM} mm（ポッチ高さ {STUD_HEIGHT_MM} mm・総高 {TOTAL_BRICK_HEIGHT_MM} mm）
            </p>
          </div>
          <button className="icon-btn" onClick={onClose} title="閉じる">
            <X size={20} />
          </button>
        </div>

        <div className="modal-body">
          <div className="spec-banner">
            <div>
              <strong>実寸比率 5 : 4 (4.0mm : 3.2mm)</strong>
              <span>横幅4.0mmに対して1段の積み上げ高さは3.2mm。本アプリはこの実寸比でボクセル化を行います。</span>
            </div>
            <div>
              <strong>実物組立ルール</strong>
              <span>フラット・スロープの傾斜側の上には通常パーツを積めません。構造検証が自動チェックします。</span>
            </div>
          </div>

          {CATEGORY_LABELS.map((cat) => {
            const parts = NANOBLOCK_PARTS.filter((p) => p.category === cat.key);
            return (
              <div key={cat.key} className="catalog-section">
                <h3>{cat.label}</h3>
                <div className="catalog-grid">
                  {parts.map((part) => (
                    <div key={part.id} className="catalog-item">
                      <PartThumbnail
                        partId={part.id}
                        colorHex={
                          part.category === 'slope'
                            ? '#D7282F'
                            : part.category === 'flat'
                            ? '#1E64C8'
                            : part.category === 'round'
                            ? '#F6D32D'
                            : part.category === 'special'
                            ? '#28964A'
                            : '#F26B1D'
                        }
                        size={48}
                      />
                      <div className="catalog-item-info">
                        <div className="catalog-item-title">
                          <strong>{part.nameJa}</strong>
                          <span className="pill">{part.codeName}</span>
                        </div>
                        <div className="catalog-item-dims">
                          {part.width}×{part.depth} ポッチ ({part.width * 4}×{part.depth * 4} mm) ・
                          上面ポッチ {part.hasCenteredHalfStud ? '中央1(0.5ズレ)' : `${part.studCells.length}個`}
                        </div>
                        <p>{part.descriptionJa}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}

          <div className="catalog-section">
            <h3>カワダ公式カラーパレット ({KAWADA_COLORS.length}色・クリア含む)</h3>
            <div className="palette-catalog-grid">
              {KAWADA_COLORS.map((c) => (
                <div key={c.id} className="palette-catalog-chip">
                  <span
                    className={`color-dot ${c.translucent ? 'translucent' : ''}`}
                    style={{ background: c.hex }}
                  />
                  <div>
                    <div className="chip-ja">{c.nameJa}</div>
                    <div className="chip-en">{c.hex}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
