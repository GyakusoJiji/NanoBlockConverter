import {
  BaseplateOption,
  getBrickOccupiedCells,
  getPartById,
  Rotation90,
} from '../nanoblock/catalog';
import { getNanoColorById } from '../nanoblock/colors';
import { LAYER_HEIGHT_MM, STUD_PITCH_MM } from '../nanoblock/constants';
import { AssemblyStep, BomEntry, PlacedBrick } from '../solver/types';
import { Locale } from '../../i18n/types';
import { renderIsometricPartSvg, renderIsometricStepSvg } from './isometricSvg';

export function computeBom(
  bricks: PlacedBrick[],
  baseplate: BaseplateOption = 'none'
): BomEntry[] {
  const map = new Map<string, BomEntry>();

  if (baseplate !== 'none') {
    const bpId = baseplate === '10x10' ? 'bp10x10' : 'bp20x20';
    const col = getNanoColorById('light_gray');
    map.set(`${bpId}::light_gray`, {
      partId: bpId,
      partNameJa: baseplate === '10x10' ? 'ベースプレート 10×10' : 'ベースプレート 20×20',
      partNameEn: baseplate === '10x10' ? 'Baseplate 10×10' : 'Baseplate 20×20',
      codeName: baseplate,
      codeNameEn: baseplate,
      colorId: 'light_gray',
      colorNameJa: col.nameJa,
      colorNameEn: col.nameEn,
      colorHex: col.hex,
      translucent: false,
      count: 1,
      isBaseplate: true,
    });
  }

  for (const b of bricks) {
    const key = `${b.partId}::${b.colorId}`;
    const existing = map.get(key);
    if (existing) {
      existing.count++;
    } else {
      const part = getPartById(b.partId);
      const col = getNanoColorById(b.colorId);
      map.set(key, {
        partId: b.partId,
        partNameJa: part.nameJa,
        partNameEn: part.nameEn,
        codeName: part.codeName,
        codeNameEn: part.codeNameEn ?? part.codeName,
        colorId: b.colorId,
        colorNameJa: col.nameJa,
        colorNameEn: col.nameEn,
        colorHex: col.hex,
        translucent: col.translucent,
        count: 1,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    if (a.isBaseplate && !b.isBaseplate) return -1;
    if (!a.isBaseplate && b.isBaseplate) return 1;
    if (b.count !== a.count) return b.count - a.count;
    return a.partNameJa.localeCompare(b.partNameJa, 'ja');
  });
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportBomCsv(bom: BomEntry[], modelName: string, locale: Locale = 'ja') {
  const isEn = locale === 'en';
  const header = isEn
    ? ['Part ID', 'Part Name', 'Code', 'Color Name', 'Color Hex', 'Translucent', 'Quantity']
    : ['パーツID', 'パーツ名', '通称', 'カラー名', 'カラーコード', 'クリア素材', '必要個数'];
  const rows = bom.map((item) => [
    item.partId,
    `"${isEn ? item.partNameEn : item.partNameJa}"`,
    `"${isEn ? (item.codeNameEn ?? item.codeName) : item.codeName}"`,
    `"${isEn ? item.colorNameEn : item.colorNameJa}"`,
    item.colorHex,
    item.translucent ? (isEn ? 'Yes' : 'はい') : isEn ? 'No' : 'いいえ',
    String(item.count),
  ]);
  const total = bom.reduce((sum, x) => sum + x.count, 0);
  rows.push(['TOTAL', isEn ? '"Total Parts"' : '"合計パーツ数"', '', '', '', '', String(total)]);

  const csvContent = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const safeName = modelName.replace(/[^\w\u3000-\u9FFF-]+/g, '_');
  triggerDownload(blob, `${safeName}_nanoblock_parts.csv`);
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function generateHtmlInstructionsDocument(
  modelName: string,
  bricks: PlacedBrick[],
  steps: AssemblyStep[],
  bom: BomEntry[],
  baseplate: BaseplateOption,
  locale: Locale = 'ja'
): string {
  const isEn = locale === 'en';
  let minX = Infinity, maxX = -Infinity, maxY = 0, minZ = Infinity, maxZ = -Infinity;
  for (const b of bricks) {
    for (const c of getBrickOccupiedCells(b)) {
      if (c.x < minX) minX = c.x;
      if (c.x > maxX) maxX = c.x;
      if (c.y > maxY) maxY = c.y;
      if (c.z < minZ) minZ = c.z;
      if (c.z > maxZ) maxZ = c.z;
    }
  }
  if (!Number.isFinite(minX)) {
    minX = 0; maxX = 0; minZ = 0; maxZ = 0;
  }

  const studW = maxX - minX + 1;
  const studD = maxZ - minZ + 1;
  const layerCount = maxY + 1;
  const physW = (studW * STUD_PITCH_MM).toFixed(1);
  const physD = (studD * STUD_PITCH_MM).toFixed(1);
  const physH = (layerCount * LAYER_HEIGHT_MM + 1.8).toFixed(1);
  const totalCount = bom.reduce((s, e) => s + e.count, 0);

  const bomRowsHtml = bom
    .map((item) => {
      const partLabel = isEn ? item.partNameEn : item.partNameJa;
      const codeLabel = isEn ? (item.codeNameEn ?? item.codeName) : item.codeName;
      const colorLabel = isEn ? item.colorNameEn : item.colorNameJa;
      return `
      <tr>
        <td>${renderIsometricPartSvg(item.partId, item.colorHex, item.translucent, 38)}</td>
        <td><strong>${escapeHtml(partLabel)}</strong> <span class="badge">${escapeHtml(codeLabel)}</span></td>
        <td><span class="swatch" style="background:${item.colorHex}"></span>${escapeHtml(colorLabel)}</td>
        <td style="text-align:right;font-weight:700;">× ${item.count}</td>
        <td style="text-align:center;"><input type="checkbox" /></td>
      </tr>`;
    })
    .join('');

  // Track placed bricks across steps and render 3D oblique (isometric) SVG per step
  const placedSoFar = new Set<string>();
  const modelBounds = { minX, maxX, minZ, maxZ, maxY };

  const stepsHtml = steps
    .map((step) => {
      const stepBrickSet = new Set(step.brickIds);
      const partsHtml = step.partsSummary
        .map((ps) => {
          const col = getNanoColorById(ps.colorId);
          const partName =
            ps.partId === 'bp10x10'
              ? isEn
                ? 'Baseplate 10×10'
                : 'ベースプレート 10×10'
              : ps.partId === 'bp20x20'
              ? isEn
                ? 'Baseplate 20×20'
                : 'ベースプレート 20×20'
              : isEn
              ? getPartById(ps.partId).nameEn
              : getPartById(ps.partId).nameJa;
          const colorName = isEn ? col.nameEn : col.nameJa;
          return `<div class="step-part">${renderIsometricPartSvg(ps.partId, col.hex, col.translucent, 34)}<span>${escapeHtml(partName)} (${escapeHtml(colorName)})</span><strong>×${ps.count}</strong></div>`;
        })
        .join('');

      const isoResult = renderIsometricStepSvg({
        allBricks: bricks,
        placedBeforeIds: placedSoFar,
        currentStepBrickIds: stepBrickSet,
        baseplate,
        isBaseplateStep: step.isBaseplate,
        modelBounds,
      });

      for (const id of stepBrickSet) {
        placedSoFar.add(id);
      }

      const viewBadge =
        isoResult.viewAngleDeg !== 0
          ? `<span class="view-badge rotated">${
              isEn ? `Rotated View ${isoResult.viewAngleDeg}°` : `視点切替 ${isoResult.viewAngleDeg}°`
            }</span>`
          : `<span class="view-badge">${isEn ? 'Isometric View' : '斜視図'}</span>`;

      const layerLabel = step.isBaseplate
        ? isEn
          ? 'Baseplate'
          : '土台準備'
        : isEn
        ? `Layer ${step.layerY + 1}`
        : `第 ${step.layerY + 1} 段`;

      const cumLabel = isEn
        ? `Total ${step.cumulativeBricks} pcs`
        : `累計 ${step.cumulativeBricks} 個`;

      return `
      <div class="step-card">
        <div class="step-head">
          <span class="step-num">STEP ${step.stepNumber} / ${steps.length}</span>
          <span class="step-layer">${layerLabel}</span>
          ${viewBadge}
          <span class="step-cum">${cumLabel}</span>
        </div>
        <div class="step-body">
          <div class="step-parts">${partsHtml}</div>
          <div class="step-diagram">${isoResult.svg}</div>
        </div>
      </div>`;
    })
    .join('');

  return `<!doctype html>
<html lang="${locale}">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(modelName)} — ${
    isEn ? 'NanoBlockConverter Assembly Instructions' : 'NanoBlockConverter 組立説明書'
  }</title>
<style>
  body { font-family: "Segoe UI", "Hiragino Sans", "Yu Gothic UI", sans-serif; margin: 0; padding: 24px; background: #f8fafc; color: #0f172a; }
  .wrap { max-width: 1200px; margin: 0 auto; }
  header { background: #0f172a; color: #fff; padding: 24px 28px; border-radius: 14px; margin-bottom: 24px; }
  header h1 { margin: 0 0 8px 0; font-size: 24px; }
  .meta { display: flex; flex-wrap: wrap; gap: 18px; font-size: 13px; color: #cbd5e1; }
  h2 { font-size: 18px; margin: 28px 0 12px; border-left: 4px solid #3b82f6; padding-left: 10px; }
  table { width: 100%; border-collapse: collapse; background: #fff; border-radius: 10px; overflow: hidden; box-shadow: 0 1px 4px rgba(0,0,0,0.08); }
  th, td { padding: 8px 12px; border-bottom: 1px solid #e2e8f0; font-size: 13px; vertical-align: middle; }
  th { background: #f1f5f9; text-align: left; }
  .swatch { display: inline-block; width: 14px; height: 14px; border-radius: 3px; border: 1px solid rgba(0,0,0,0.25); vertical-align: middle; margin-right: 6px; }
  .badge { background: #e2e8f0; color: #334155; font-size: 11px; padding: 2px 6px; border-radius: 4px; margin-left: 4px; }
  .steps-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(430px, 1fr)); gap: 16px; }
  .step-card { background: #fff; border: 1px solid #cbd5e1; border-radius: 12px; padding: 14px 16px; break-inside: avoid; box-shadow: 0 2px 6px rgba(15,23,42,0.06); }
  .step-head { display: flex; align-items: center; gap: 8px; border-bottom: 1px solid #f1f5f9; padding-bottom: 8px; margin-bottom: 10px; }
  .step-num { font-weight: 800; color: #2563eb; font-size: 14px; }
  .step-layer { background: #eff6ff; color: #1d4ed8; padding: 2px 8px; border-radius: 99px; font-size: 12px; font-weight: 600; }
  .view-badge { background: #f1f5f9; color: #475569; padding: 2px 7px; border-radius: 99px; font-size: 11px; font-weight: 600; }
  .view-badge.rotated { background: #fef3c7; color: #b45309; }
  .step-cum { margin-left: auto; font-size: 11px; color: #64748b; }
  .step-body { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .step-parts { flex: 1; min-width: 155px; display: flex; flex-direction: column; gap: 5px; }
  .step-part { display: flex; align-items: center; gap: 6px; font-size: 12px; background: #f8fafc; padding: 4px 7px; border-radius: 7px; border: 1px solid #e2e8f0; }
  .step-part strong { margin-left: auto; }
  .step-diagram { background: linear-gradient(180deg, #f8fafc 0%, #eef2f7 100%); border: 1px solid #cbd5e1; border-radius: 10px; padding: 6px; display: flex; align-items: center; justify-content: center; min-width: 220px; }
  .iso-diagram { display: block; max-width: 100%; height: auto; }
  @media print {
    body { background: #fff; padding: 0; }
    .steps-grid { grid-template-columns: repeat(2, 1fr); gap: 10px; }
    .step-card { page-break-inside: avoid; box-shadow: none; }
  }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <h1>${escapeHtml(modelName)} — ${
    isEn ? 'NanoBlock Assembly Instructions' : 'ナノブロック組立説明書'
  }</h1>
    <div class="meta">
      <span>${
        isEn
          ? `Finished Size: ${studW}×${studD} studs / ${layerCount} layers (${physW} × ${physD} × ${physH} mm)`
          : `完成サイズ: ${studW}×${studD}ポッチ / ${layerCount}段 (${physW} × ${physD} × ${physH} mm)`
      }</span>
      <span>${isEn ? `Total Parts: ${totalCount} pcs` : `合計パーツ数: ${totalCount} 個`}</span>
      <span>${isEn ? `Assembly Steps: ${steps.length}` : `組立ステップ数: ${steps.length}`}</span>
    </div>
  </header>

  <h2>${
    isEn ? 'Parts List (BOM / Kawada Spec)' : '必要パーツ一覧 (BOM / Kawada 規格)'
  }</h2>
  <table>
    <thead>
      <tr><th>${isEn ? 'Shape' : '形状'}</th><th>${isEn ? 'Part Name' : 'パーツ名'}</th><th>${
    isEn ? 'Color' : 'カラー'
  }</th><th style="text-align:right">${isEn ? 'Qty' : '数量'}</th><th style="text-align:center">${
    isEn ? 'Check' : '確認'
  }</th></tr>
    </thead>
    <tbody>${bomRowsHtml}</tbody>
  </table>

  <h2>${
    isEn
      ? 'Step-by-Step Assembly Guide (Isometric View · Red Highlight & Arrow = Parts Placed in Step)'
      : 'ステップ別 組立ガイド（斜視図・赤枠＆矢印＝このステップで配置するパーツ）'
  }</h2>
  <div class="steps-grid">${stepsHtml}</div>
</div>
</body>
</html>`;
}

export function exportHtmlInstructions(
  modelName: string,
  bricks: PlacedBrick[],
  steps: AssemblyStep[],
  bom: BomEntry[],
  baseplate: BaseplateOption,
  locale: Locale = 'ja'
) {
  const html = generateHtmlInstructionsDocument(modelName, bricks, steps, bom, baseplate, locale);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
  const safeName = modelName.replace(/[^\w\u3000-\u9FFF-]+/g, '_');
  triggerDownload(blob, `${safeName}_instructions.html`);
}

export interface ProjectSaveData {
  version: 1;
  modelName: string;
  baseplate: BaseplateOption;
  bricks: PlacedBrick[];
}

export function exportProjectJson(modelName: string, bricks: PlacedBrick[], baseplate: BaseplateOption) {
  const data: ProjectSaveData = {
    version: 1,
    modelName,
    baseplate,
    bricks,
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const safeName = modelName.replace(/[^\w\u3000-\u9FFF-]+/g, '_');
  triggerDownload(blob, `${safeName}_nanoblock_project.json`);
}

export function parseProjectJson(text: string, locale: Locale = 'ja'): ProjectSaveData {
  const obj = JSON.parse(text);
  if (!obj || !Array.isArray(obj.bricks)) {
    throw new Error(
      locale === 'en'
        ? 'Not a valid NanoBlockConverter project JSON file.'
        : '有効な NanoBlockConverter プロジェクトJSONではありません。'
    );
  }
  const bricks: PlacedBrick[] = obj.bricks.map((b: Partial<PlacedBrick>, i: number) => ({
    id: String(b.id ?? `imp_${i}`),
    partId: String(b.partId ?? 'b1x1'),
    x: Number(b.x ?? 0),
    y: Number(b.y ?? 0),
    z: Number(b.z ?? 0),
    rotation: ((Number(b.rotation ?? 0) % 4 + 4) % 4) as Rotation90,
    colorId: String(b.colorId ?? 'white'),
    isAutoSupport: b.isAutoSupport ? true : undefined,
  }));
  return {
    version: 1,
    modelName: String(obj.modelName ?? 'Imported Project'),
    baseplate: obj.baseplate === '10x10' || obj.baseplate === '20x20' ? obj.baseplate : 'none',
    bricks,
  };
}
