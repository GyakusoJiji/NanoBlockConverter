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
import { useI18n } from '../i18n/I18nContext';
import { getPartCodeName, getPartDescription } from '../i18n/translations';
import { PartThumbnail } from './PartThumbnail';

interface PartsCatalogModalProps {
  open: boolean;
  onClose: () => void;
}

export const PartsCatalogModal: React.FC<PartsCatalogModalProps> = ({ open, onClose }) => {
  const { locale, t } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const categoryLabels: Array<{ key: PartCategory; label: string }> = [
    { key: 'basic', label: t.catalog.catBasic },
    { key: 'corner', label: t.catalog.catCorner },
    { key: 'round', label: t.catalog.catRound },
    { key: 'slope', label: t.catalog.catSlope },
    { key: 'flat', label: t.catalog.catFlat },
    { key: 'special', label: t.catalog.catSpecial },
  ];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>{t.catalog.title}</h2>
            <p className="muted-sm">
              {t.catalog.subtitle(
                STUD_PITCH_MM,
                LAYER_HEIGHT_MM,
                STUD_DIAMETER_MM,
                STUD_HEIGHT_MM,
                TOTAL_BRICK_HEIGHT_MM
              )}
            </p>
          </div>
          <button className="icon-btn" onClick={onClose} title={t.catalog.closeTitle}>
            <X size={20} />
          </button>
        </div>

        <div className="modal-body">
          <div className="spec-banner">
            <div>
              <strong>{t.catalog.ratioTitle}</strong>
              <span>{t.catalog.ratioDesc}</span>
            </div>
            <div>
              <strong>{t.catalog.rulesTitle}</strong>
              <span>{t.catalog.rulesDesc}</span>
            </div>
          </div>

          {categoryLabels.map((cat) => {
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
                          <strong>{locale === 'en' ? part.nameEn : part.nameJa}</strong>
                          <span className="pill">{getPartCodeName(part, locale)}</span>
                        </div>
                        <div className="catalog-item-dims">
                          {t.catalog.partDims(
                            part.width,
                            part.depth,
                            part.width * 4,
                            part.depth * 4,
                            part.hasCenteredHalfStud
                              ? t.catalog.studHalfCenter
                              : t.catalog.studCount(part.studCells.length)
                          )}
                        </div>
                        <p>{getPartDescription(part, locale)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}

          <div className="catalog-section">
            <h3>{t.catalog.paletteSectionTitle(KAWADA_COLORS.length)}</h3>
            <div className="palette-catalog-grid">
              {KAWADA_COLORS.map((c) => (
                <div key={c.id} className="palette-catalog-chip">
                  <span
                    className={`color-dot ${c.translucent ? 'translucent' : ''}`}
                    style={{ background: c.hex }}
                  />
                  <div>
                    <div className="chip-ja">{locale === 'en' ? c.nameEn : c.nameJa}</div>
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
