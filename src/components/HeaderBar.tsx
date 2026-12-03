import React, { useRef } from 'react';
import {
  Blocks,
  BookOpen,
  Box,
  Film,
  FolderOpen,
  Save,
  Sparkles,
  Upload,
} from 'lucide-react';
import { SAMPLE_MODELS, SampleModelId } from '../core/importers/sampleModels';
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
            <span>1. モデル読込・編集</span>
          </button>
          <button
            className={`stage-tab ${stage === 'convert' ? 'active' : ''}`}
            onClick={() => onChangeStage('convert')}
          >
            <Sparkles size={15} />
            <span>2. ナノブロック変換</span>
          </button>
          <button
            className={`stage-tab ${stage === 'brick' ? 'active' : ''}`}
            onClick={() => onChangeStage('brick')}
            disabled={!hasBricks}
          >
            <Blocks size={15} />
            <span>3. ブロック微調整</span>
          </button>
          <button
            className={`stage-tab ${stage === 'assembly' ? 'active' : ''}`}
            onClick={() => onChangeStage('assembly')}
            disabled={!hasBricks}
          >
            <Film size={15} />
            <span>4. 組立アニメ・出力</span>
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
          title="STLまたはBambu Lab .3mfファイルを読み込む"
        >
          <Upload size={15} />
          <span>STL / 3MF を開く</span>
        </button>

        <select
          className="select-compact"
          value=""
          onChange={(e) => {
            const val = e.target.value as SampleModelId;
            if (val) onLoadSample(val);
          }}
          title="サンプルモデルを読み込む"
        >
          <option value="" disabled>
            サンプルモデル...
          </option>
          {SAMPLE_MODELS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nameJa}
            </option>
          ))}
        </select>

        <button
          className="btn btn-ghost"
          onClick={onSaveProject}
          disabled={!hasBricks}
          title="現在のブロック編集データをJSON保存"
        >
          <Save size={15} />
          <span>保存</span>
        </button>

        <button
          className="btn btn-ghost"
          onClick={() => jsonFileRef.current?.click()}
          title="保存したプロジェクトJSONを読み込む"
        >
          <FolderOpen size={15} />
          <span>読込</span>
        </button>

        <button
          className="btn btn-outline"
          onClick={onOpenCatalog}
          title="カワダ ナノブロックパーツ規格図鑑"
        >
          <BookOpen size={15} />
          <span>パーツ図鑑</span>
        </button>
      </div>
    </header>
  );
};
