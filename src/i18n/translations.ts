import { getPartById, NanoPartDef } from '../core/nanoblock/catalog';
import { getNanoColorById } from '../core/nanoblock/colors';
import { BaseplateOption } from '../core/nanoblock/catalog';
import { Locale } from './types';

export interface Translations {
  app: {
    pageTitle: string;
    hudModel: string;
    hudConvert: string;
    hudBrick: string;
    hudAssemblyEmpty: string;
    hudAssemblyBaseplate: string;
    hudAssemblyStep: (stepNum: number, total: number, detail: string) => string;
    hudAssemblyLayer: (layerNum: number) => string;
    dropTitle: string;
    dropSub: string;
    toastConverted: (count: number, score: number) => string;
    toastConvertError: (msg: string) => string;
    toastInvalidFile: string;
    toastNoTriangles: string;
    toastFileLoadError: (msg: string) => string;
    toastProjectLoaded: (name: string, count: number) => string;
    toastProjectLoadError: (msg: string) => string;
    toastEyedropper: (partId: string, colorId: string) => string;
    toastOptimizeLayer: (layerNum: number) => string;
    toastResetBricks: string;
    toastEnableBaseplate: (bp: BaseplateOption) => string;
    toastVideoInit: string;
    toastVideoSaved: (filename: string) => string;
    toastVideoCancelled: string;
    toastVideoError: (msg: string) => string;
  };
  header: {
    stageModel: string;
    stageConvert: string;
    stageBrick: string;
    stageAssembly: string;
    openMesh: string;
    openMeshTitle: string;
    samplePlaceholder: string;
    sampleTitle: string;
    save: string;
    saveTitle: string;
    load: string;
    loadTitle: string;
    catalog: string;
    catalogTitle: string;
    languageToggleAria: string;
    langModeLabel: string;
  };
  viewport: {
    iso: string;
    isoTitle: string;
    front: string;
    frontTitle: string;
    side: string;
    sideTitle: string;
    top: string;
    topTitle: string;
  };
  modelEditor: {
    infoTitle: string;
    resetBtn: string;
    resetTitle: string;
    formatTriCount: string;
    estDimensions: string;
    estDimensionsValue: (x: number, z: number, y: number) => string;
    finalSizeMm: string;
    colorAssignmentTitle: string;
    sizeScalingTitle: string;
    studsUnit: (n: number) => string;
    maxLengthStuds: string;
    overallScale: (pct: number) => string;
    axisWidthX: string;
    axisHeightY: string;
    axisDepthZ: string;
    orientationTitle: string;
    axisX: string;
    axisY: string;
    axisZ: string;
    flipX: string;
    flipY: string;
    flipZ: string;
    autoGround: string;
    simplifyCropTitle: string;
    wireframe: string;
    meshSimplifyLabel: string;
    simplifyLevels: [string, string, string, string];
    cropMinY: (pct: number) => string;
    cropMaxY: (pct: number) => string;
    executeConvert: string;
  };
  convert: {
    paletteTitle: string;
    presetStarter12: string;
    presetStandard27: string;
    presetAll33: string;
    buildabilityTitle: string;
    strictBuildability: string;
    overhangSupport: string;
    supportClearPillars: string;
    supportSolidMatch: string;
    supportNone: string;
    baseplateLabel: string;
    baseplateNone: string;
    baseplate10x10: string;
    baseplate20x20: string;
    hollowModeLabel: string;
    hollowSolid: string;
    hollowShell: string;
    hollowSmart: string;
    smartHollowHint: string;
    internalColorBridging: string;
    simplifyNoiseLabel: string;
    simplifyStrengths: [string, string, string];
    partTypesTitle: string;
    useCornerBricks: string;
    useSlopes: string;
    useRounds: string;
    useFlats: string;
    totalParts: string;
    partsCount: (n: number) => string;
    interlockingRatio: string;
    specialPartsSummary: string;
    autoSupportParts: string;
    hollowSavedParts: string;
    savedPartsValue: (n: number) => string;
    hollowedCells: string;
    hollowedCellsValue: (n: number) => string;
    buildStatus: string;
    buildableScore: (score: number) => string;
    needsFixScore: (score: number) => string;
    reconverting: string;
    reconvert: string;
    goToBrickEditor: string;
    goToAssembly: string;
  };
  brickEditor: {
    toolsTitle: string;
    undoTitle: string;
    redoTitle: string;
    resetTitle: string;
    toolSelect: string;
    toolAdd: string;
    toolPaint: string;
    toolEyedropper: string;
    toolDelete: string;
    addHintBefore: string;
    addHintKey: string;
    addHintAfter: (deg: number) => string;
    selectedBrickTitle: string;
    deleteBtn: string;
    selectedMeta: (x: number, layer: number, z: number, deg: number) => string;
    rotate90: string;
    applyColor: string;
    replacePart: string;
    nudgeLabel: string;
    partSelectorTitle: string;
    rotateActiveTitle: string;
    catBasic: string;
    catCorner: string;
    catRound: string;
    catSlope: string;
    catFlat: string;
    catSpecial: string;
    blockColorTitle: string;
    slicerTitle: string;
    xrayTitle: string;
    xrayBtn: string;
    visibleLayersAll: (maxLayer: number) => string;
    visibleLayersSlice: (sliceLayer: number) => string;
    showAllLayers: string;
    optimizeLayerBtn: (layerNum: number) => string;
  };
  assembly: {
    granularityTitle: string;
    modeSmart: string;
    modeBrick: string;
    modeLayer: string;
    playbackTitle: string;
    stepBadge: (current: number, total: number) => string;
    firstStepTitle: string;
    prevStepTitle: string;
    playPauseTitle: string;
    pause: string;
    play: string;
    nextStepTitle: string;
    lastStepTitle: string;
    playbackSpeed: string;
    showGhost: string;
    ghostOpacity: (pct: number) => string;
    dimPrevious: string;
    turntable: string;
    stepPartsTitle: string;
    baseplatePill: string;
    layerPill: (layerNum: number) => string;
    baseplate10Name: string;
    baseplate20Name: string;
    exportTitle: string;
    videoResolution: string;
    res720p: string;
    res1080p: string;
    cancelExport: string;
    exportVideoBtn: string;
    exportHtmlBtn: string;
    exportCsvBtn: string;
  };
  audit: {
    emptyMessage: string;
    title: string;
    buildableOk: string;
    needsFix: string;
    scoreUnit: string;
    totalPartsLabel: string;
    totalPartsValue: (n: number) => string;
    footprintLabel: string;
    footprintValue: (x: number, z: number) => string;
    physicalSizeLabel: string;
    layerPitchLabel: string;
    layerPitchValue: (mm: number) => string;
    crossSeamLabel: string;
    okBanner: string;
    issueClickTitle: string;
    enableRecommendedBaseplate: (bp: BaseplateOption) => string;
    bomTitle: (kindCount: number) => string;
    csvTitle: string;
  };
  catalog: {
    title: string;
    subtitle: (pitch: number, layerH: number, studD: number, studH: number, totalH: number) => string;
    closeTitle: string;
    ratioTitle: string;
    ratioDesc: string;
    rulesTitle: string;
    rulesDesc: string;
    catBasic: string;
    catCorner: string;
    catRound: string;
    catSlope: string;
    catFlat: string;
    catSpecial: string;
    partDims: (w: number, d: number, mmW: number, mmD: number, studText: string) => string;
    studHalfCenter: string;
    studCount: (n: number) => string;
    paletteSectionTitle: (count: number) => string;
  };
}

const JA: Translations = {
  app: {
    pageTitle: 'NanoBlockConverter — STL / 3MF ナノブロック変換＆組立アニメ出力',
    hudModel: 'STL / 3MF 元モデル編集中 — サイズや向き・簡素化を調整して変換してください',
    hudConvert: 'ドラッグで3D回転 / ホイール拡大 — 実物ナノブロック規格 (4×4×3.2mm) で変換中',
    hudBrick: '左クリック: ツール操作 / 右ドラッグ: 平行移動 / Rキー: 回転 / Ctrl+Z: 戻す',
    hudAssemblyEmpty: '組立ステップ',
    hudAssemblyBaseplate: 'ベースプレート設置',
    hudAssemblyStep: (s, t, detail) => `STEP ${s} / ${t} — ${detail}`,
    hudAssemblyLayer: (l) => `第 ${l} 段を組立て`,
    dropTitle: 'STL または Bambu Lab 3MF ファイルをドロップ',
    dropSub: 'ドロップしてモデルを読み込みます',
    toastConverted: (count, score) => `ナノブロック変換完了: ${count}パーツ (スコア ${score}点)`,
    toastConvertError: (msg) => `変換エラー: ${msg}`,
    toastInvalidFile: '対応しているファイル形式は .stl または .3mf のみです。',
    toastNoTriangles: 'メッシュ内に有効な三角形が見つかりませんでした。',
    toastFileLoadError: (msg) => `ファイル読み込みに失敗しました: ${msg}`,
    toastProjectLoaded: (name, count) => `プロジェクト「${name}」を読み込みました (${count}パーツ)`,
    toastProjectLoadError: (msg) => `プロジェクト読込エラー: ${msg}`,
    toastEyedropper: (partId, colorId) => `スポイト取得: ${partId} / ${colorId}`,
    toastOptimizeLayer: (l) => `第 ${l} 段のブロック統合を最適化しました`,
    toastResetBricks: '変換直後の状態にリセットしました',
    toastEnableBaseplate: (bp) => `ベースプレート (${bp}) を有効にしました`,
    toastVideoInit: '動画エンコーダを初期化中...',
    toastVideoSaved: (filename) => `組立動画を保存しました: ${filename}`,
    toastVideoCancelled: '動画出力をキャンセルしました',
    toastVideoError: (msg) => `動画出力エラー: ${msg}`,
  },
  header: {
    stageModel: '1. モデル読込・編集',
    stageConvert: '2. ナノブロック変換',
    stageBrick: '3. ブロック微調整',
    stageAssembly: '4. 組立アニメ・出力',
    openMesh: 'STL / 3MF を開く',
    openMeshTitle: 'STLまたはBambu Lab .3mfファイルを読み込む',
    samplePlaceholder: 'サンプルモデル...',
    sampleTitle: 'サンプルモデルを読み込む',
    save: '保存',
    saveTitle: '現在のブロック編集データをJSON保存',
    load: '読込',
    loadTitle: '保存したプロジェクトJSONを読み込む',
    catalog: 'パーツ図鑑',
    catalogTitle: 'カワダ ナノブロックパーツ規格図鑑',
    languageToggleAria: '表示言語を切り替え (Japanese / English)',
    langModeLabel: 'Japanese',
  },
  viewport: {
    iso: '斜め',
    isoTitle: '斜めビュー',
    front: '正面',
    frontTitle: '正面ビュー',
    side: '側面',
    sideTitle: '側面ビュー',
    top: '上面',
    topTitle: '上面ビュー',
  },
  modelEditor: {
    infoTitle: '読み込んだモデル情報',
    resetBtn: 'リセット',
    resetTitle: 'モデル編集をリセット',
    formatTriCount: '形式 / 三角形数',
    estDimensions: '想定ブロック規模',
    estDimensionsValue: (x, z, y) => `${x}×${z}ポッチ・${y}段`,
    finalSizeMm: '仕上がり実寸 (mm)',
    colorAssignmentTitle: 'カラー / フィラメント割り当て',
    sizeScalingTitle: 'サイズ・縮小変更',
    studsUnit: (n) => `${n} ポッチ`,
    maxLengthStuds: '最大長（ポッチ数）',
    overallScale: (pct) => `全体縮小・拡大倍率 (${pct}%)`,
    axisWidthX: '幅 X',
    axisHeightY: '高 Y',
    axisDepthZ: '奥 Z',
    orientationTitle: '向き・回転・反転',
    axisX: 'X軸',
    axisY: 'Y軸',
    axisZ: 'Z軸',
    flipX: 'X反転',
    flipY: 'Y反転',
    flipZ: 'Z反転',
    autoGround: '底面を床に自動接地 (Min Y = 0)',
    simplifyCropTitle: 'モデル簡素化・トリミング',
    wireframe: 'ワイヤー枠',
    meshSimplifyLabel: 'メッシュ簡素化（頂点クラスタリング）',
    simplifyLevels: ['なし', '弱', '中', '強'],
    cropMinY: (pct) => `下カット (Y min ${pct}%)`,
    cropMaxY: (pct) => `上カット (Y max ${pct}%)`,
    executeConvert: 'ナノブロックへ変換を実行',
  },
  convert: {
    paletteTitle: 'カラー・パレット',
    presetStarter12: '基本12色',
    presetStandard27: '標準27色',
    presetAll33: '全33色(クリア)',
    buildabilityTitle: '実物組立保証・構造設定',
    strictBuildability: '実物組立性を厳格保証（宙浮きゼロ）',
    overhangSupport: 'オーバーハング補強方式',
    supportClearPillars: '透明クリア柱で目立たず補強（推奨）',
    supportSolidMatch: '本体同色ブロックで補強',
    supportNone: '自動補強なし（警告のみ表示）',
    baseplateLabel: '土台ベースプレート',
    baseplateNone: 'なし（モデル底面で自立）',
    baseplate10x10: '10×10 ベースプレート (40×40mm)',
    baseplate20x20: '20×20 ベースプレート (80×80mm)',
    hollowModeLabel: '中空化・部品数削減',
    hollowSolid: '中実 (なし)',
    hollowShell: '標準中空',
    hollowSmart: 'スマート省略',
    smartHollowHint: 'モデル形状と強度を保てる内部ピースを自動検証して省略します。',
    internalColorBridging: '内部カラー継ぎ目またぎ結合（強度優先）',
    simplifyNoiseLabel: '形状の簡素化・ノイズ除去',
    simplifyStrengths: ['なし', '標準', '強 (滑らか)'],
    partTypesTitle: '使用パーツ種類 (Kawada公式形状)',
    useCornerBricks: 'L字コーナー (2×2 L字) を使用',
    useSlopes: 'スロープ（斜め 1×2 / 2×2）を天面仕上げに使う',
    useRounds: '丸ブロック（1×1R / 2×2R）を先端・円柱に使う',
    useFlats: 'フラット（ポッチなし）で最上面を滑らかに',
    totalParts: '変換結果パーツ総数',
    partsCount: (n) => `${n.toLocaleString()} 個`,
    interlockingRatio: '相互ロック結合率',
    specialPartsSummary: 'スロープ / 丸 / フラット',
    autoSupportParts: '自動補強パーツ数',
    hollowSavedParts: '中空省略による削減',
    savedPartsValue: (n) => `-${n} パーツ`,
    hollowedCells: '中空化セル数',
    hollowedCellsValue: (n) => `-${n} セル`,
    buildStatus: '組立判定',
    buildableScore: (score) => `組立可能 (スコア ${score})`,
    needsFixScore: (score) => `要修正 (${score})`,
    reconverting: '再変換中...',
    reconvert: '設定を反映して再変換',
    goToBrickEditor: '微調整へ',
    goToAssembly: '組立アニメ',
  },
  brickEditor: {
    toolsTitle: '編集ツール',
    undoTitle: '元に戻す (Ctrl+Z)',
    redoTitle: 'やり直す (Ctrl+Y)',
    resetTitle: '変換直後に戻す',
    toolSelect: '選択',
    toolAdd: '追加',
    toolPaint: '色塗り',
    toolEyedropper: 'スポイト',
    toolDelete: '削除',
    addHintBefore: '緑ゴースト＝配置可能 ／ 赤＝重なり・支えなし。',
    addHintKey: 'Rキー',
    addHintAfter: (deg) => `で回転 (${deg}°)`,
    selectedBrickTitle: '選択中のブロック',
    deleteBtn: '削除',
    selectedMeta: (x, layer, z, deg) => `位置 (${x}, ${layer}段, ${z}) ・ 回転 ${deg}°`,
    rotate90: '90°回転',
    applyColor: '選択色に変更',
    replacePart: '形状置換',
    nudgeLabel: '位置微調整:',
    partSelectorTitle: 'パーツ選択',
    rotateActiveTitle: '配置向きを90°回転 (R)',
    catBasic: '基本',
    catCorner: 'L字',
    catRound: '丸',
    catSlope: '斜め',
    catFlat: 'フラット',
    catSpecial: 'ニコイチ',
    blockColorTitle: 'ブロックカラー',
    slicerTitle: '段スライサー・X線診断',
    xrayTitle: '宙浮き・片持ち・弱接合を色分け可視化',
    xrayBtn: 'X線診断',
    visibleLayersAll: (maxLayer) => `表示段: 全段 (1〜${maxLayer}段)`,
    visibleLayersSlice: (sliceLayer) => `表示段: 1〜${sliceLayer}段`,
    showAllLayers: '全表示',
    optimizeLayerBtn: (layerNum) => `第 ${layerNum} 段の1×1を自動統合`,
  },
  assembly: {
    granularityTitle: 'ステップ粒度',
    modeSmart: 'スマート手順',
    modeBrick: '1パーツずつ',
    modeLayer: '1段ごと',
    playbackTitle: '組立アニメーション再生',
    stepBadge: (c, t) => `STEP ${c} / ${t}`,
    firstStepTitle: '最初のステップへ',
    prevStepTitle: '1つ前のステップ',
    playPauseTitle: '再生 / 一時停止 (Space)',
    pause: '一時停止',
    play: '再生',
    nextStepTitle: '次のステップ',
    lastStepTitle: '完成までスキップ',
    playbackSpeed: '再生速度',
    showGhost: '未配置パーツの完成ゴーストを表示',
    ghostOpacity: (pct) => `ゴースト透明度 (${pct}%)`,
    dimPrevious: '既設パーツを控えめ表示（新規パーツを強調）',
    turntable: 'ターンテーブル自動回転',
    stepPartsTitle: 'このステップの必要パーツ',
    baseplatePill: '土台準備',
    layerPill: (l) => `第 ${l} 段`,
    baseplate10Name: 'ベースプレート 10×10',
    baseplate20Name: 'ベースプレート 20×20',
    exportTitle: '組立アニメーション動画・説明書出力',
    videoResolution: '動画解像度',
    res720p: 'HD 1280×720',
    res1080p: 'Full HD 1920×1080',
    cancelExport: '書き出しを中止',
    exportVideoBtn: '組立アニメーション動画を出力 (MP4/WebM)',
    exportHtmlBtn: 'HTML 組立説明書を保存',
    exportCsvBtn: '必要パーツ一覧 CSV (BOM) 出力',
  },
  audit: {
    emptyMessage: 'モデルをナノブロック変換すると構造診断と部品表が表示されます。',
    title: '実物組立性チェック',
    buildableOk: '組立OK',
    needsFix: '要調整',
    scoreUnit: '点',
    totalPartsLabel: '総パーツ数:',
    totalPartsValue: (n) => `${n} 個`,
    footprintLabel: '横×奥行:',
    footprintValue: (x, z) => `${x}×${z} ポッチ`,
    physicalSizeLabel: '実寸幅:',
    layerPitchLabel: '縦ピッチ:',
    layerPitchValue: (mm) => `1段 ${mm} mm`,
    crossSeamLabel: '跨ぎロック率:',
    okBanner: '宙浮き・支えなし・重複はゼロです。実際のナノブロックで安定して組み立てられます。',
    issueClickTitle: 'クリックで該当ブロックへ注目',
    enableRecommendedBaseplate: (bp) => `推奨ベースプレート (${bp}) をONにする`,
    bomTitle: (kindCount) => `必要パーツ一覧 (${kindCount}種)`,
    csvTitle: 'CSVダウンロード',
  },
  catalog: {
    title: 'カワダ ナノブロック公式規格＆対応パーツ図鑑',
    subtitle: (pitch, layerH, studD, studH, totalH) =>
      `基本ピッチ ${pitch}×${pitch} mm ／ 本体積み上げ高さ ${layerH} mm ／ ポッチ径 φ${studD} mm（ポッチ高さ ${studH} mm・総高 ${totalH} mm）`,
    closeTitle: '閉じる',
    ratioTitle: '実寸比率 5 : 4 (4.0mm : 3.2mm)',
    ratioDesc: '横幅4.0mmに対して1段の積み上げ高さは3.2mm。本アプリはこの実寸比でボクセル化を行います。',
    rulesTitle: '実物組立ルール',
    rulesDesc: 'フラット・スロープの傾斜側の上には通常パーツを積めません。構造検証が自動チェックします。',
    catBasic: '基本ブロック (Basic)',
    catCorner: 'コーナー (L字)',
    catRound: '丸・円柱 (Round)',
    catSlope: 'スロープ (傾斜)',
    catFlat: 'フラット (ポッチなし仕上げ)',
    catSpecial: '特殊パーツ (ニコイチ)',
    partDims: (w, d, mmW, mmD, studText) =>
      `${w}×${d} ポッチ (${mmW}×${mmD} mm) ・ 上面ポッチ ${studText}`,
    studHalfCenter: '中央1(0.5ズレ)',
    studCount: (n) => `${n}個`,
    paletteSectionTitle: (count) => `カワダ公式カラーパレット (${count}色・クリア含む)`,
  },
};

const EN: Translations = {
  app: {
    pageTitle: 'NanoBlockConverter — STL / 3MF to NanoBlock & Assembly Animation',
    hudModel: 'Editing Source STL / 3MF — Adjust size, orientation, and simplification, then convert',
    hudConvert: 'Drag to orbit / Scroll to zoom — Converting to Kawada NanoBlock spec (4×4×3.2mm)',
    hudBrick: 'Left-click: Apply tool / Right-drag: Pan / R: Rotate / Ctrl+Z: Undo',
    hudAssemblyEmpty: 'Assembly Steps',
    hudAssemblyBaseplate: 'Place Baseplate',
    hudAssemblyStep: (s, t, detail) => `STEP ${s} / ${t} — ${detail}`,
    hudAssemblyLayer: (l) => `Build Layer ${l}`,
    dropTitle: 'Drop STL or Bambu Lab 3MF File',
    dropSub: 'Drop to load 3D model',
    toastConverted: (count, score) => `Conversion complete: ${count} parts (Score ${score}/100)`,
    toastConvertError: (msg) => `Conversion error: ${msg}`,
    toastInvalidFile: 'Only .stl and .3mf files are supported.',
    toastNoTriangles: 'No valid triangles found in mesh.',
    toastFileLoadError: (msg) => `Failed to load file: ${msg}`,
    toastProjectLoaded: (name, count) => `Loaded project "${name}" (${count} parts)`,
    toastProjectLoadError: (msg) => `Failed to load project: ${msg}`,
    toastEyedropper: (partId, colorId) => `Picked: ${partId} / ${colorId}`,
    toastOptimizeLayer: (l) => `Optimized Layer ${l} brick merging`,
    toastResetBricks: 'Reset to converted bricks',
    toastEnableBaseplate: (bp) => `Enabled baseplate (${bp})`,
    toastVideoInit: 'Initializing video encoder...',
    toastVideoSaved: (filename) => `Saved assembly video: ${filename}`,
    toastVideoCancelled: 'Video export cancelled',
    toastVideoError: (msg) => `Video export error: ${msg}`,
  },
  header: {
    stageModel: '1. Model & Edit',
    stageConvert: '2. Convert',
    stageBrick: '3. Brick Editor',
    stageAssembly: '4. Assembly & Export',
    openMesh: 'Open STL / 3MF',
    openMeshTitle: 'Load an STL or Bambu Lab .3mf file',
    samplePlaceholder: 'Sample Models...',
    sampleTitle: 'Load a sample model',
    save: 'Save',
    saveTitle: 'Save current brick project as JSON',
    load: 'Load',
    loadTitle: 'Load a saved project JSON',
    catalog: 'Parts Guide',
    catalogTitle: 'Kawada NanoBlock Official Parts & Specs Guide',
    languageToggleAria: 'Switch language (Japanese / English)',
    langModeLabel: 'English',
  },
  viewport: {
    iso: 'Iso',
    isoTitle: 'Isometric View',
    front: 'Front',
    frontTitle: 'Front View',
    side: 'Side',
    sideTitle: 'Side View',
    top: 'Top',
    topTitle: 'Top View',
  },
  modelEditor: {
    infoTitle: 'Loaded Model Info',
    resetBtn: 'Reset',
    resetTitle: 'Reset model edits',
    formatTriCount: 'Format / Triangles',
    estDimensions: 'Est. Brick Grid',
    estDimensionsValue: (x, z, y) => `${x}×${z} studs · ${y} layers`,
    finalSizeMm: 'Target Size (mm)',
    colorAssignmentTitle: 'Color / Filament Mapping',
    sizeScalingTitle: 'Size & Scaling',
    studsUnit: (n) => `${n} studs`,
    maxLengthStuds: 'Max Dimension (Studs)',
    overallScale: (pct) => `Overall Scale (${pct}%)`,
    axisWidthX: 'Width X',
    axisHeightY: 'Height Y',
    axisDepthZ: 'Depth Z',
    orientationTitle: 'Orientation & Mirror',
    axisX: 'X-Axis',
    axisY: 'Y-Axis',
    axisZ: 'Z-Axis',
    flipX: 'Flip X',
    flipY: 'Flip Y',
    flipZ: 'Flip Z',
    autoGround: 'Auto-ground bottom to floor (Min Y = 0)',
    simplifyCropTitle: 'Simplify & Crop',
    wireframe: 'Wireframe',
    meshSimplifyLabel: 'Mesh Simplification (Vertex Clustering)',
    simplifyLevels: ['Off', 'Low', 'Med', 'High'],
    cropMinY: (pct) => `Bottom Cut (Y min ${pct}%)`,
    cropMaxY: (pct) => `Top Cut (Y max ${pct}%)`,
    executeConvert: 'Convert to NanoBlock',
  },
  convert: {
    paletteTitle: 'Color Palette',
    presetStarter12: 'Starter 12',
    presetStandard27: 'Standard 27',
    presetAll33: 'All 33 (Clear)',
    buildabilityTitle: 'Buildability & Structure',
    strictBuildability: 'Strict buildability guarantee (zero floating)',
    overhangSupport: 'Overhang Support Mode',
    supportClearPillars: 'Clear translucent pillars (Recommended)',
    supportSolidMatch: 'Color-matched solid bricks',
    supportNone: 'No auto-support (warnings only)',
    baseplateLabel: 'Baseplate',
    baseplateNone: 'None (free-standing)',
    baseplate10x10: '10×10 Baseplate (40×40mm)',
    baseplate20x20: '20×20 Baseplate (80×80mm)',
    hollowModeLabel: 'Hollowing & Part Reduction',
    hollowSolid: 'Solid',
    hollowShell: 'Shell (2-stud)',
    hollowSmart: 'Smart Hollow',
    smartHollowHint: 'Safely omits interior bricks while verifying exterior shape and structural stability.',
    internalColorBridging: 'Interior color seam bridging (strength priority)',
    simplifyNoiseLabel: 'Shape Smoothing & Noise Removal',
    simplifyStrengths: ['None', 'Normal', 'Strong'],
    partTypesTitle: 'Allowed Part Types (Kawada Spec)',
    useCornerBricks: 'Use L-Corner bricks (2×2 L)',
    useSlopes: 'Use Slopes (1×2 / 2×2) for sloped tops',
    useRounds: 'Use Round bricks (1×1R / 2×2R) for curves/tips',
    useFlats: 'Use Flat tiles (studless) on top surfaces',
    totalParts: 'Converted Parts',
    partsCount: (n) => `${n.toLocaleString()} pcs`,
    interlockingRatio: 'Cross-seam Interlock',
    specialPartsSummary: 'Slopes / Rounds / Flats',
    autoSupportParts: 'Auto-Support Parts',
    hollowSavedParts: 'Saved by Hollowing',
    savedPartsValue: (n) => `-${n} pcs`,
    hollowedCells: 'Hollowed Voxels',
    hollowedCellsValue: (n) => `-${n} cells`,
    buildStatus: 'Buildability',
    buildableScore: (score) => `Buildable (Score ${score})`,
    needsFixScore: (score) => `Needs Fix (${score})`,
    reconverting: 'Converting...',
    reconvert: 'Apply Settings & Reconvert',
    goToBrickEditor: 'Edit Bricks',
    goToAssembly: 'Assembly',
  },
  brickEditor: {
    toolsTitle: 'Edit Tools',
    undoTitle: 'Undo (Ctrl+Z)',
    redoTitle: 'Redo (Ctrl+Y)',
    resetTitle: 'Reset to converted bricks',
    toolSelect: 'Select',
    toolAdd: 'Add',
    toolPaint: 'Paint',
    toolEyedropper: 'Pick',
    toolDelete: 'Delete',
    addHintBefore: 'Green ghost = Valid / Red = Overlap or unsupported. Press ',
    addHintKey: 'R',
    addHintAfter: (deg) => ` to rotate (${deg}°)`,
    selectedBrickTitle: 'Selected Brick',
    deleteBtn: 'Delete',
    selectedMeta: (x, layer, z, deg) => `Pos (${x}, Layer ${layer}, ${z}) · Rot ${deg}°`,
    rotate90: 'Rotate 90°',
    applyColor: 'Apply Color',
    replacePart: 'Replace Shape',
    nudgeLabel: 'Nudge:',
    partSelectorTitle: 'Part Selector',
    rotateActiveTitle: 'Rotate placement 90° (R)',
    catBasic: 'Basic',
    catCorner: 'Corner',
    catRound: 'Round',
    catSlope: 'Slope',
    catFlat: 'Flat',
    catSpecial: 'Offset',
    blockColorTitle: 'Brick Color',
    slicerTitle: 'Layer Slicer & X-Ray',
    xrayTitle: 'Color-highlight floating, cantilevered, and weak joints',
    xrayBtn: 'X-Ray',
    visibleLayersAll: (maxLayer) => `Layers: All (1–${maxLayer})`,
    visibleLayersSlice: (sliceLayer) => `Layers: 1–${sliceLayer}`,
    showAllLayers: 'Show All',
    optimizeLayerBtn: (layerNum) => `Merge 1×1 Bricks on Layer ${layerNum}`,
  },
  assembly: {
    granularityTitle: 'Step Granularity',
    modeSmart: 'Smart Steps',
    modeBrick: 'Per Brick',
    modeLayer: 'Per Layer',
    playbackTitle: 'Assembly Animation',
    stepBadge: (c, t) => `STEP ${c} / ${t}`,
    firstStepTitle: 'First step',
    prevStepTitle: 'Previous step',
    playPauseTitle: 'Play / Pause (Space)',
    pause: 'Pause',
    play: 'Play',
    nextStepTitle: 'Next step',
    lastStepTitle: 'Skip to end',
    playbackSpeed: 'Playback Speed',
    showGhost: 'Show remaining ghost outline',
    ghostOpacity: (pct) => `Ghost Transparency (${pct}%)`,
    dimPrevious: 'Dim placed bricks (highlight new bricks)',
    turntable: 'Auto-rotate turntable',
    stepPartsTitle: 'Parts for This Step',
    baseplatePill: 'Baseplate',
    layerPill: (l) => `Layer ${l}`,
    baseplate10Name: 'Baseplate 10×10',
    baseplate20Name: 'Baseplate 20×20',
    exportTitle: 'Export Video & Instructions',
    videoResolution: 'Video Resolution',
    res720p: 'HD 1280×720',
    res1080p: 'Full HD 1920×1080',
    cancelExport: 'Cancel Export',
    exportVideoBtn: 'Export Assembly Video (MP4/WebM)',
    exportHtmlBtn: 'Save HTML Instructions',
    exportCsvBtn: 'Export Parts List CSV (BOM)',
  },
  audit: {
    emptyMessage: 'Convert a model to inspect structural buildability and view the parts list.',
    title: 'Buildability Audit',
    buildableOk: 'Buildable',
    needsFix: 'Needs Fix',
    scoreUnit: 'pts',
    totalPartsLabel: 'Total Parts:',
    totalPartsValue: (n) => `${n} pcs`,
    footprintLabel: 'Footprint:',
    footprintValue: (x, z) => `${x}×${z} studs`,
    physicalSizeLabel: 'Physical Size:',
    layerPitchLabel: 'Layer Pitch:',
    layerPitchValue: (mm) => `${mm} mm / layer`,
    crossSeamLabel: 'Cross-seam Lock:',
    okBanner: 'Zero floating, unsupported, or colliding bricks. Ready to build with real NanoBlocks.',
    issueClickTitle: 'Click to focus affected bricks',
    enableRecommendedBaseplate: (bp) => `Enable Recommended Baseplate (${bp})`,
    bomTitle: (kindCount) => `Parts List (${kindCount} types)`,
    csvTitle: 'Download CSV',
  },
  catalog: {
    title: 'Kawada NanoBlock Spec & Parts Guide',
    subtitle: (pitch, layerH, studD, studH, totalH) =>
      `Stud Pitch ${pitch}×${pitch} mm / Layer Height ${layerH} mm / Stud Ø${studD} mm (Stud H ${studH} mm · Total ${totalH} mm)`,
    closeTitle: 'Close',
    ratioTitle: 'True Aspect Ratio 5 : 4 (4.0mm : 3.2mm)',
    ratioDesc: 'Each stud is 4.0mm wide and each layer stacks 3.2mm high. Voxelization preserves this exact physical ratio.',
    rulesTitle: 'Physical Assembly Rules',
    rulesDesc: 'Standard bricks cannot stack onto studless flat tiles or sloped faces. The structural audit enforces this.',
    catBasic: 'Basic Bricks',
    catCorner: 'Corner Bricks (L-Shape)',
    catRound: 'Round Bricks',
    catSlope: 'Slope Bricks',
    catFlat: 'Flat Tiles (Studless)',
    catSpecial: 'Special Offset Parts',
    partDims: (w, d, mmW, mmD, studText) =>
      `${w}×${d} studs (${mmW}×${mmD} mm) · Top studs: ${studText}`,
    studHalfCenter: '1 centered (0.5 offset)',
    studCount: (n) => `${n}`,
    paletteSectionTitle: (count) => `Kawada Official Color Palette (${count} colors incl. Clear)`,
  },
};

export const TRANSLATIONS: Record<Locale, Translations> = {
  ja: JA,
  en: EN,
};

export function getTranslations(locale: Locale): Translations {
  return TRANSLATIONS[locale] ?? JA;
}

export function getPartName(partId: string, locale: Locale): string {
  if (partId === 'bp10x10') {
    return locale === 'en' ? EN.assembly.baseplate10Name : JA.assembly.baseplate10Name;
  }
  if (partId === 'bp20x20') {
    return locale === 'en' ? EN.assembly.baseplate20Name : JA.assembly.baseplate20Name;
  }
  const part = getPartById(partId);
  return locale === 'en' ? part.nameEn : part.nameJa;
}

export function getPartCodeName(part: NanoPartDef, locale: Locale): string {
  return locale === 'en' ? (part.codeNameEn ?? part.codeName) : part.codeName;
}

export function getPartDescription(part: NanoPartDef, locale: Locale): string {
  return locale === 'en' ? part.descriptionEn : part.descriptionJa;
}

export function getColorName(colorId: string, locale: Locale): string {
  const color = getNanoColorById(colorId);
  return locale === 'en' ? color.nameEn : color.nameJa;
}
