import React, { useEffect, useRef, useState } from 'react';
import {
  Blocks,
  BookOpen,
  Box,
  ChevronDown,
  Film,
  FolderOpen,
  Globe,
  Save,
  Sparkles,
  Upload,
} from 'lucide-react';
import { SAMPLE_MODELS, SampleModelId } from '../core/importers/sampleModels';
import { useI18n } from '../i18n/I18nContext';
import { AppStage } from './Viewport3D';

interface HeaderBarProps {
  stage: AppStage;
  onChangeStage: (stage: AppStage) => void;
  modelName: string;
  hasBricks: boolean;
  onImportMeshFile: (file: File) => void;
  onLoadSample: (id: SampleModelId) => void;
  onSaveProject: () => void;
  onLoadProjectFile: (file: File) => void;
  onOpenCatalog: () => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  stage,
  onChangeStage,
  modelName,
  hasBricks,
  onImportMeshFile,
  onLoadSample,
  onSaveProject,
  onLoadProjectFile,
  onOpenCatalog,
}) => {
  const meshFileRef = useRef<HTMLInputElement | null>(null);
  const jsonFileRef = useRef<HTMLInputElement | null>(null);
  const menuWrapRef = useRef<HTMLDivElement | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const { locale, toggleLocale, t } = useI18n();

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  return (
    <header className="topbar">
      <div className="topbar-left">
        <div className="brand">
          <div className="brand-logo">NB</div>
          <div>
            <div className="brand-title">NanoBlockConverter</div>
            <div className="brand-sub" title={modelName}>
              {modelName}
            </div>
          </div>
        </div>

        <nav className="stage-tabs">
          <button
            className={`stage-tab ${stage === 'model' ? 'active' : ''}`}
            onClick={() => onChangeStage('model')}
          >
            <Box size={15} />
            <span>{t.header.stageModel}</span>
          </button>
          <button
            className={`stage-tab ${stage === 'convert' ? 'active' : ''}`}
            onClick={() => onChangeStage('convert')}
          >
            <Sparkles size={15} />
            <span>{t.header.stageConvert}</span>
          </button>
          <button
            className={`stage-tab ${stage === 'brick' ? 'active' : ''}`}
            onClick={() => onChangeStage('brick')}
            disabled={!hasBricks}
          >
            <Blocks size={15} />
            <span>{t.header.stageBrick}</span>
          </button>
          <button
            className={`stage-tab ${stage === 'assembly' ? 'active' : ''}`}
            onClick={() => onChangeStage('assembly')}
            disabled={!hasBricks}
          >
            <Film size={15} />
            <span>{t.header.stageAssembly}</span>
          </button>
        </nav>
      </div>

      <div className="topbar-actions">
        <input
          ref={meshFileRef}
          type="file"
          accept=".stl,.3mf"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onImportMeshFile(f);
            e.target.value = '';
          }}
        />
        <input
          ref={jsonFileRef}
          type="file"
          accept=".json"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onLoadProjectFile(f);
            e.target.value = '';
          }}
        />

        <button
          className="btn btn-primary"
          onClick={() => meshFileRef.current?.click()}
          title={t.header.openMeshTitle}
        >
          <Upload size={15} />
          <span>{t.header.openMesh}</span>
        </button>

        <div className="menu-dropdown-wrap" ref={menuWrapRef}>
          <button
            type="button"
            className={`btn btn-ghost ${menuOpen ? 'active' : ''}`}
            onClick={() => setMenuOpen((o) => !o)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
          >
            <FolderOpen size={15} />
            <span>{t.header.projectMenu}</span>
            <ChevronDown size={14} />
          </button>

          {menuOpen && (
            <div className="menu-dropdown" role="menu">
              <div className="menu-group-label">{t.header.samplesGroupLabel}</div>
              {SAMPLE_MODELS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="menuitem"
                  className="menu-item"
                  onClick={() => {
                    onLoadSample(s.id);
                    setMenuOpen(false);
                  }}
                >
                  <Sparkles size={14} className="menu-item-icon" />
                  <div className="menu-item-text">
                    <span className="menu-item-title">
                      {locale === 'en' ? s.nameEn : s.nameJa}
                    </span>
                    <span className="menu-item-sub">
                      {locale === 'en' ? s.subtitleEn : s.subtitleJa}
                    </span>
                  </div>
                </button>
              ))}

              <div className="menu-divider" />
              <div className="menu-group-label">{t.header.projectGroupLabel}</div>

              <button
                type="button"
                role="menuitem"
                className="menu-item"
                disabled={!hasBricks}
                title={t.header.saveTitle}
                onClick={() => {
                  onSaveProject();
                  setMenuOpen(false);
                }}
              >
                <Save size={14} className="menu-item-icon" />
                <div className="menu-item-text">
                  <span className="menu-item-title">{t.header.save}</span>
                  <span className="menu-item-sub">{t.header.saveTitle}</span>
                </div>
              </button>

              <button
                type="button"
                role="menuitem"
                className="menu-item"
                title={t.header.loadTitle}
                onClick={() => {
                  jsonFileRef.current?.click();
                  setMenuOpen(false);
                }}
              >
                <FolderOpen size={14} className="menu-item-icon" />
                <div className="menu-item-text">
                  <span className="menu-item-title">{t.header.load}</span>
                  <span className="menu-item-sub">{t.header.loadTitle}</span>
                </div>
              </button>
            </div>
          )}
        </div>

        <button
          className="btn btn-outline"
          onClick={onOpenCatalog}
          title={t.header.catalogTitle}
        >
          <BookOpen size={15} />
          <span>{t.header.catalog}</span>
        </button>

        <button
          type="button"
          className="btn btn-outline lang-toggle-single"
          onClick={toggleLocale}
          aria-label={t.header.languageToggleAria}
          title={t.header.languageToggleAria}
        >
          <Globe size={15} />
          <span>{t.header.langModeLabel}</span>
        </button>
      </div>
    </header>
  );
};
