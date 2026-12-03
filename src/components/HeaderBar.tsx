import React, { useRef } from 'react';
import {
  Blocks,
  BookOpen,
  Box,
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
  const { locale, toggleLocale, t } = useI18n();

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

        <select
          className="select-compact"
          value=""
          onChange={(e) => {
            const val = e.target.value as SampleModelId;
            if (val) onLoadSample(val);
          }}
          title={t.header.sampleTitle}
        >
          <option value="" disabled>
            {t.header.samplePlaceholder}
          </option>
          {SAMPLE_MODELS.map((s) => (
            <option key={s.id} value={s.id}>
              {locale === 'en' ? s.nameEn : s.nameJa}
            </option>
          ))}
        </select>

        <button
          className="btn btn-ghost"
          onClick={onSaveProject}
          disabled={!hasBricks}
          title={t.header.saveTitle}
        >
          <Save size={15} />
          <span>{t.header.save}</span>
        </button>

        <button
          className="btn btn-ghost"
          onClick={() => jsonFileRef.current?.click()}
          title={t.header.loadTitle}
        >
          <FolderOpen size={15} />
          <span>{t.header.load}</span>
        </button>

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
