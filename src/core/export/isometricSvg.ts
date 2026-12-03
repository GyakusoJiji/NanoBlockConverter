import {
  BaseplateOption,
  getBaseplateSize,
  getBrickOccupiedCells,
  getPartById,
  getRotatedPartSpec,
} from '../nanoblock/catalog';
import { getNanoColorById, hexToRgb, rgbToHex } from '../nanoblock/colors';
import { PlacedBrick } from '../solver/types';

export type ViewAngleDeg = 0 | 90 | 180 | 270;

export interface IsometricStepSvgResult {
  svg: string;
  viewAngleDeg: ViewAngleDeg;
  width: number;
  height: number;
}

const ISO_COS = 0.8660254; // cos(30deg)
const ISO_SIN = 0.5; // sin(30deg)
const LAYER_RATIO = 0.8; // 3.2mm / 4.0mm = 0.8 (authentic Kawada 5:4 aspect ratio)

function f1(n: number): string {
  return Number.isFinite(n) ? n.toFixed(1) : '0';
}

function shadeHex(hex: string, factor: number): string {
  const [r, g, b] = hexToRgb(hex);
  return rgbToHex([r * factor, g * factor, b * factor]);
}

function mixHex(hexA: string, hexB: string, t: number): string {
  const [ar, ag, ab] = hexToRgb(hexA);
  const [br, bg, bb] = hexToRgb(hexB);
  return rgbToHex([
    ar + (br - ar) * t,
    ag + (bg - ag) * t,
    ab + (bb - ab) * t,
  ]);
}

function ptStr(pts: Array<[number, number]>): string {
  return pts.map(([x, y]) => `${f1(x)},${f1(y)}`).join(' ');
}

function rotateCell(
  x: number,
  z: number,
  angle: ViewAngleDeg
): { vx: number; vz: number } {
  switch (angle) {
    case 0:
      return { vx: x, vz: z };
    case 90:
      return { vx: z, vz: -x - 1 };
    case 180:
      return { vx: -x - 1, vz: -z - 1 };
    case 270:
      return { vx: -z - 1, vz: x };
  }
}

function rotateDir(
  dx: number,
  dz: number,
  angle: ViewAngleDeg
): { vx: number; vz: number } {
  switch (angle) {
    case 0:
      return { vx: dx, vz: dz };
    case 90:
      return { vx: dz, vz: -dx };
    case 180:
      return { vx: -dx, vz: -dz };
    case 270:
      return { vx: -dz, vz: dx };
  }
}

/**
 * Renders a crisp 3D isometric/oblique SVG icon for an individual Kawada NanoBlock part
 * (used in the HTML BOM table and step parts badges).
 */
export function renderIsometricPartSvg(
  partId: string,
  colorHex: string,
  translucent: boolean,
  size = 40
): string {
  const opacity = translucent ? '0.62' : '1';
  const strokeCol = translucent ? '#0284c7' : '#1e293b';

  if (partId === 'bp10x10' || partId === 'bp20x20') {
    const cx = size * 0.5;
    const cy = size * 0.56;
    const r = size * 0.36;
    const h = size * 0.12;
    const topPts: Array<[number, number]> = [
      [cx, cy - r * 0.52],
      [cx + r, cy],
      [cx, cy + r * 0.52],
      [cx - r, cy],
    ];
    const leftPts: Array<[number, number]> = [
      [cx - r, cy],
      [cx, cy + r * 0.52],
      [cx, cy + r * 0.52 + h],
      [cx - r, cy + h],
    ];
    const rightPts: Array<[number, number]> = [
      [cx, cy + r * 0.52],
      [cx + r, cy],
      [cx + r, cy + h],
      [cx, cy + r * 0.52 + h],
    ];
    let studs = '';
    for (const sx of [-0.35, 0.35]) {
      for (const sz of [-0.35, 0.35]) {
        const px = cx + (sx - sz) * r * 0.52;
        const py = cy + (sx + sz) * r * 0.27;
        studs += `<ellipse cx="${f1(px)}" cy="${f1(py)}" rx="${f1(size * 0.06)}" ry="${f1(size * 0.035)}" fill="${shadeHex(colorHex, 1.08)}" stroke="${strokeCol}" stroke-width="0.7"/>`;
      }
    }
    return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg"><polygon points="${ptStr(leftPts)}" fill="${shadeHex(colorHex, 0.86)}" stroke="${strokeCol}" stroke-width="1"/><polygon points="${ptStr(rightPts)}" fill="${shadeHex(colorHex, 0.7)}" stroke="${strokeCol}" stroke-width="1"/><polygon points="${ptStr(topPts)}" fill="${colorHex}" stroke="${strokeCol}" stroke-width="1"/>${studs}</svg>`;
  }

  const part = getPartById(partId);
  const w = Math.min(4, part.width);
  const d = Math.min(2, part.depth);
  const span = Math.max(w + d, 3.2);
  const u = (size * 0.72) / span;
  const H = (part.category === 'flat' ? 0.48 : 0.82) * u;
  const studRx = u * 0.28;
  const studRy = studRx * 0.58;
  const studH = u * 0.24;

  const proj = (px: number, py: number, pz: number): [number, number] => [
    size * 0.5 + (px - pz) * ISO_COS * u,
    size * 0.56 + (px + pz) * ISO_SIN * u - py,
  ];

  const ox = -w * 0.5;
  const oz = -d * 0.5;

  if (part.category === 'round') {
    const rx = size * 0.27;
    const ry = size * 0.14;
    const cx = size * 0.5;
    const topY = size * 0.38;
    const botY = size * 0.68;
    return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg" style="opacity:${opacity}">
      <path d="M ${f1(cx - rx)} ${f1(topY)} L ${f1(cx - rx)} ${f1(botY)} A ${f1(rx)} ${f1(ry)} 0 0 0 ${f1(cx + rx)} ${f1(botY)} L ${f1(cx + rx)} ${f1(topY)} Z" fill="${shadeHex(colorHex, 0.8)}" stroke="${strokeCol}" stroke-width="1"/>
      <ellipse cx="${f1(cx)}" cy="${f1(topY)}" rx="${f1(rx)}" ry="${f1(ry)}" fill="${colorHex}" stroke="${strokeCol}" stroke-width="1"/>
      <ellipse cx="${f1(cx)}" cy="${f1(topY - size * 0.08)}" rx="${f1(rx * 0.45)}" ry="${f1(ry * 0.55)}" fill="${shadeHex(colorHex, 1.07)}" stroke="${strokeCol}" stroke-width="0.9"/>
    </svg>`;
  }

  const hFrontX = part.category === 'slope' ? H * 0.24 : H;
  const p001 = proj(ox, 0, oz + d);
  const p101 = proj(ox + w, 0, oz + d);
  const p100 = proj(ox + w, 0, oz);

  const t010 = proj(ox, H, oz);
  const t110 = proj(ox + w, hFrontX, oz);
  const t111 = proj(ox + w, hFrontX, oz + d);
  const t011 = proj(ox, H, oz + d);

  let extra = '';
  // Left-front (+Z)
  extra += `<polygon points="${ptStr([p001, p101, t111, t011])}" fill="${shadeHex(colorHex, 0.87)}" stroke="${strokeCol}" stroke-width="1" stroke-linejoin="round"/>`;
  // Right-front (+X)
  extra += `<polygon points="${ptStr([p101, p100, t110, t111])}" fill="${shadeHex(colorHex, 0.72)}" stroke="${strokeCol}" stroke-width="1" stroke-linejoin="round"/>`;
  // Top (+Y)
  extra += `<polygon points="${ptStr([t010, t110, t111, t011])}" fill="${colorHex}" stroke="${strokeCol}" stroke-width="1" stroke-linejoin="round"/>`;

  // Studs
  const studCenters: Array<[number, number]> = [];
  if (part.hasCenteredHalfStud) {
    studCenters.push([ox + w * 0.5, oz + d * 0.5]);
  } else if (part.category !== 'flat') {
    const studW = part.category === 'slope' ? 1 : w;
    for (let sx = 0; sx < studW; sx++) {
      for (let sz = 0; sz < d; sz++) {
        studCenters.push([ox + sx + 0.5, oz + sz + 0.5]);
      }
    }
  }

  for (const [sx, sz] of studCenters) {
    const [bx, by] = proj(sx, H, sz);
    const ty = by - studH;
    extra += `<path d="M ${f1(bx - studRx)} ${f1(ty)} L ${f1(bx - studRx)} ${f1(by)} A ${f1(studRx)} ${f1(studRy)} 0 0 0 ${f1(bx + studRx)} ${f1(by)} L ${f1(bx + studRx)} ${f1(ty)} Z" fill="${shadeHex(colorHex, 0.82)}" stroke="${strokeCol}" stroke-width="0.7"/>`;
    extra += `<ellipse cx="${f1(bx)}" cy="${f1(ty)}" rx="${f1(studRx)}" ry="${f1(studRy)}" fill="${shadeHex(colorHex, 1.08)}" stroke="${strokeCol}" stroke-width="0.75"/>`;
  }

  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg" style="opacity:${opacity}">${extra}</svg>`;
}

interface CellRenderRecord {
  brick: PlacedBrick;
  vx: number;
  y: number;
  vz: number;
  isNew: boolean;
  isTranslucent: boolean;
  isFlat: boolean;
  isRound: boolean;
  isSlope: boolean;
  hasStudOnTop: boolean;
  slopeDirView?: { vx: number; vz: number };
  baseColorHex: string;
}

function cellKey(vx: number, y: number, vz: number): string {
  return `${vx},${y},${vz}`;
}

function chooseBestViewAngle(
  bricks: PlacedBrick[],
  placedBeforeIds: Set<string>,
  currentStepBrickIds: Set<string>
): ViewAngleDeg {
  if (currentStepBrickIds.size === 0) return 0;

  const angles: ViewAngleDeg[] = [0, 90, 180, 270];
  let bestAngle: ViewAngleDeg = 0;
  let bestVisible = -1;

  for (const angle of angles) {
    const opaqueSet = new Set<string>();
    const newCells: Array<{ vx: number; y: number; vz: number }> = [];

    for (const b of bricks) {
      const isNew = currentStepBrickIds.has(b.id);
      const isOld = placedBeforeIds.has(b.id);
      if (!isNew && !isOld) continue;
      const col = getNanoColorById(b.colorId);
      for (const c of getBrickOccupiedCells(b)) {
        const { vx, vz } = rotateCell(c.x, c.z, angle);
        if (!col.translucent) {
          opaqueSet.add(cellKey(vx, c.y, vz));
        }
        if (isNew) {
          newCells.push({ vx, y: c.y, vz });
        }
      }
    }

    let visibleCount = 0;
    for (const nc of newCells) {
      const topCovered = opaqueSet.has(cellKey(nc.vx, nc.y + 1, nc.vz));
      const rightCovered = opaqueSet.has(cellKey(nc.vx + 1, nc.y, nc.vz));
      const leftCovered = opaqueSet.has(cellKey(nc.vx, nc.y, nc.vz + 1));

      // Check diagonal ray occlusion in front of the cell
      let diagBlocked = false;
      for (let d = 1; d <= 6; d++) {
        const by = nc.y + Math.round(d * 1.25);
        if (
          opaqueSet.has(cellKey(nc.vx + d, by, nc.vz + d)) ||
          opaqueSet.has(cellKey(nc.vx + d, nc.y + d, nc.vz + d))
        ) {
          diagBlocked = true;
          break;
        }
      }

      if (!diagBlocked && (!topCovered || !rightCovered || !leftCovered)) {
        visibleCount++;
      }
    }

    // Keep default 0deg whenever any newly placed cell is clearly visible
    if (angle === 0 && visibleCount > 0) {
      return 0;
    }
    if (visibleCount > bestVisible) {
      bestVisible = visibleCount;
      bestAngle = angle;
    }
  }

  return bestAngle;
}

/**
 * Generates an accurate 3D isometric/oblique SVG step illustration showing previously
 * placed bricks (muted), newly placed bricks (vivid + red outline + drop-in arrow),
 * authentic 5:4 Kawada height ratio, baseplate, and automatic occlusion view rotation.
 */
export function renderIsometricStepSvg(params: {
  allBricks: PlacedBrick[];
  placedBeforeIds: Set<string>;
  currentStepBrickIds: Set<string>;
  baseplate: BaseplateOption;
  isBaseplateStep?: boolean;
  modelBounds: { minX: number; maxX: number; minZ: number; maxZ: number; maxY: number };
}): IsometricStepSvgResult {
  const {
    allBricks,
    placedBeforeIds,
    currentStepBrickIds,
    baseplate,
    isBaseplateStep,
    modelBounds,
  } = params;

  const viewAngleDeg = isBaseplateStep
    ? 0
    : chooseBestViewAngle(allBricks, placedBeforeIds, currentStepBrickIds);

  // Determine model extents in view space (including baseplate if active)
  const bpSize = getBaseplateSize(baseplate);
  const modelSpanX = modelBounds.maxX - modelBounds.minX + 1;
  const modelSpanZ = modelBounds.maxZ - modelBounds.minZ + 1;
  const bpStartX = modelBounds.minX - Math.floor((bpSize - modelSpanX) / 2);
  const bpStartZ = modelBounds.minZ - Math.floor((bpSize - modelSpanZ) / 2);

  let minVx = Infinity, maxVx = -Infinity, minVz = Infinity, maxVz = -Infinity;
  const expandBounds = (x: number, z: number) => {
    const { vx, vz } = rotateCell(x, z, viewAngleDeg);
    if (vx < minVx) minVx = vx;
    if (vx + 1 > maxVx) maxVx = vx + 1;
    if (vz < minVz) minVz = vz;
    if (vz + 1 > maxVz) maxVz = vz + 1;
  };

  for (let x = modelBounds.minX; x <= modelBounds.maxX; x++) {
    for (let z = modelBounds.minZ; z <= modelBounds.maxZ; z++) {
      expandBounds(x, z);
    }
  }
  if (bpSize > 0) {
    expandBounds(bpStartX, bpStartZ);
    expandBounds(bpStartX + bpSize - 1, bpStartZ + bpSize - 1);
  }
  if (!Number.isFinite(minVx)) {
    minVx = 0; maxVx = 1; minVz = 0; maxVz = 1;
  }

  const totalY = Math.max(1, modelBounds.maxY + 1);
  // Compute unscaled projected bounding box at unit u = 1
  const rawW = (maxVx - minVx + (maxVz - minVz)) * ISO_COS;
  const rawH = (maxVx - minVx + (maxVz - minVz)) * ISO_SIN + totalY * LAYER_RATIO;

  const targetMaxPx = 290;
  const u = Math.max(4.5, Math.min(16, targetMaxPx / Math.max(rawW, rawH * 1.15, 2)));

  // Project view-space (vx, y_layers, vz) to raw pixel space before viewBox offset
  const rawProj = (vx: number, yLayers: number, vz: number): [number, number] => [
    (vx - vz) * ISO_COS * u,
    (vx + vz) * ISO_SIN * u - yLayers * LAYER_RATIO * u,
  ];

  // Compute exact pixel bounds across all 8 corners of bounding volume + arrow headroom
  let pMinX = Infinity, pMaxX = -Infinity, pMinY = Infinity, pMaxY = -Infinity;
  for (const vx of [minVx, maxVx]) {
    for (const vz of [minVz, maxVz]) {
      for (const yl of [-0.4, totalY + 1.2]) {
        const [px, py] = rawProj(vx, yl, vz);
        if (px < pMinX) pMinX = px;
        if (px > pMaxX) pMaxX = px;
        if (py < pMinY) pMinY = py;
        if (py > pMaxY) pMaxY = py;
      }
    }
  }

  const pad = 14;
  const width = Math.max(180, Math.ceil(pMaxX - pMinX + pad * 2));
  const height = Math.max(160, Math.ceil(pMaxY - pMinY + pad * 2 + 10));
  const offX = pad - pMinX;
  const offY = pad - pMinY + 8;

  const proj = (vx: number, yLayers: number, vz: number): [number, number] => {
    const [rx, ry] = rawProj(vx, yLayers, vz);
    return [rx + offX, ry + offY];
  };

  // Build visible cell records
  const cellMap = new Map<string, CellRenderRecord>();
  const records: CellRenderRecord[] = [];
  const activeStepBricks: PlacedBrick[] = [];

  for (const b of allBricks) {
    const isNew = currentStepBrickIds.has(b.id);
    const isOld = placedBeforeIds.has(b.id);
    if (!isNew && !isOld) continue;
    if (isNew) activeStepBricks.push(b);

    const spec = getRotatedPartSpec(b.partId, b.rotation);
    const col = getNanoColorById(b.colorId);
    const studKeySet = new Set(spec.studCells.map((s) => `${b.x + s.dx},${b.z + s.dz}`));
    const slopeDirView = spec.slopeDownDir
      ? rotateDir(spec.slopeDownDir.x, spec.slopeDownDir.z, viewAngleDeg)
      : undefined;

    for (const c of spec.cells) {
      const gx = b.x + c.dx;
      const gz = b.z + c.dz;
      const { vx, vz } = rotateCell(gx, gz, viewAngleDeg);
      const rec: CellRenderRecord = {
        brick: b,
        vx,
        y: b.y,
        vz,
        isNew,
        isTranslucent: col.translucent,
        isFlat: spec.part.category === 'flat',
        isRound: spec.part.category === 'round',
        isSlope: spec.part.category === 'slope',
        hasStudOnTop: studKeySet.has(`${gx},${gz}`),
        slopeDirView,
        baseColorHex: col.hex,
      };
      cellMap.set(cellKey(vx, b.y, vz), rec);
      records.push(rec);
    }
  }

  // Painter's algorithm: y ascending, then (vx + vz) ascending, then vx ascending
  records.sort((a, b) => {
    if (a.y !== b.y) return a.y - b.y;
    const da = a.vx + a.vz;
    const db = b.vx + b.vz;
    if (da !== db) return da - db;
    return a.vx - b.vx;
  });

  const partsSvg: string[] = [];

  // 1. Ground footprint reference diamond or Baseplate
  if (bpSize > 0) {
    const bpCells = [
      rotateCell(bpStartX, bpStartZ, viewAngleDeg),
      rotateCell(bpStartX + bpSize - 1, bpStartZ, viewAngleDeg),
      rotateCell(bpStartX + bpSize - 1, bpStartZ + bpSize - 1, viewAngleDeg),
      rotateCell(bpStartX, bpStartZ + bpSize - 1, viewAngleDeg),
    ];
    const bMinVx = Math.min(...bpCells.map((c) => c.vx));
    const bMaxVx = Math.max(...bpCells.map((c) => c.vx)) + 1;
    const bMinVz = Math.min(...bpCells.map((c) => c.vz));
    const bMaxVz = Math.max(...bpCells.map((c) => c.vz)) + 1;

    const top00 = proj(bMinVx, 0, bMinVz);
    const top10 = proj(bMaxVx, 0, bMinVz);
    const top11 = proj(bMaxVx, 0, bMaxVz);
    const top01 = proj(bMinVx, 0, bMaxVz);
    const bot10 = proj(bMaxVx, -0.45, bMinVz);
    const bot11 = proj(bMaxVx, -0.45, bMaxVz);
    const bot01 = proj(bMinVx, -0.45, bMaxVz);

    const bpStroke = isBaseplateStep ? '#ef4444' : '#64748b';
    const bpStrokeW = isBaseplateStep ? '1.8' : '1';
    partsSvg.push(
      `<polygon points="${ptStr([top01, top11, bot11, bot01])}" fill="#94a3b8" stroke="${bpStroke}" stroke-width="${bpStrokeW}"/>`,
      `<polygon points="${ptStr([top11, top10, bot10, bot11])}" fill="#7c8798" stroke="${bpStroke}" stroke-width="${bpStrokeW}"/>`,
      `<polygon points="${ptStr([top00, top10, top11, top01])}" fill="#cbd5e1" stroke="${bpStroke}" stroke-width="${bpStrokeW}"/>`
    );

    if (isBaseplateStep) {
      // Draw subtle stud dots on baseplate when this is the baseplate step
      const studRx = u * 0.25;
      const studRy = studRx * 0.58;
      for (let vx = bMinVx; vx < bMaxVx; vx += 2) {
        for (let vz = bMinVz; vz < bMaxVz; vz += 2) {
          const [sx, sy] = proj(vx + 0.5, 0, vz + 0.5);
          partsSvg.push(
            `<ellipse cx="${f1(sx)}" cy="${f1(sy)}" rx="${f1(studRx)}" ry="${f1(studRy)}" fill="#e2e8f0" stroke="#64748b" stroke-width="0.5"/>`
          );
        }
      }
    }
  } else {
    // Subtle ground shadow diamond under model bounds
    const g00 = proj(minVx, 0, minVz);
    const g10 = proj(maxVx, 0, minVz);
    const g11 = proj(maxVx, 0, maxVz);
    const g01 = proj(minVx, 0, maxVz);
    partsSvg.push(
      `<polygon points="${ptStr([g00, g10, g11, g01])}" fill="#e2e8f0" fill-opacity="0.45" stroke="#cbd5e1" stroke-width="0.8" stroke-dasharray="3 2"/>`
    );
  }

  const isOpaqueFull = (rec: CellRenderRecord | undefined): boolean =>
    Boolean(rec && !rec.isTranslucent && !rec.isFlat && !rec.isRound && !rec.isSlope);

  const studRx = u * 0.28;
  const studRy = studRx * 0.58;
  const studHeightL = 0.42; // relative to LAYER_RATIO (3.2mm) ~1.35mm visual stud

  // 2. Render each cell back-to-front
  for (const rec of records) {
    const { vx, y, vz, brick, isNew, isTranslucent } = rec;

    const rightNeigh = cellMap.get(cellKey(vx + 1, y, vz));
    const leftNeigh = cellMap.get(cellKey(vx, y, vz + 1));
    const topNeigh = cellMap.get(cellKey(vx, y + 1, vz));

    // Cull completely occluded old interior cells for clean lightweight SVGs
    if (!isNew && isOpaqueFull(rightNeigh) && isOpaqueFull(leftNeigh) && isOpaqueFull(topNeigh)) {
      continue;
    }

    const fillBase = isNew ? rec.baseColorHex : mixHex(rec.baseColorHex, '#e2e8f0', 0.34);
    const topFill = fillBase;
    const leftFill = shadeHex(fillBase, 0.87);
    const rightFill = shadeHex(fillBase, 0.72);
    const edgeColor = isNew ? '#dc2626' : isTranslucent ? '#0284c7' : '#334155';
    const edgeWidth = isNew ? 1.45 : 0.75;
    const fillOpacityAttr = isTranslucent ? ' fill-opacity="0.54"' : '';

    if (rec.isRound) {
      const [cx, botY] = proj(vx + 0.5, y, vz + 0.5);
      const [, topY] = proj(vx + 0.5, y + 1, vz + 0.5);
      const rx = u * 0.55;
      const ry = rx * 0.56;
      partsSvg.push(
        `<path d="M ${f1(cx - rx)} ${f1(topY)} L ${f1(cx - rx)} ${f1(botY)} A ${f1(rx)} ${f1(ry)} 0 0 0 ${f1(cx + rx)} ${f1(botY)} L ${f1(cx + rx)} ${f1(topY)} Z" fill="${leftFill}"${fillOpacityAttr} stroke="${edgeColor}" stroke-width="${edgeWidth}"/>`,
        `<ellipse cx="${f1(cx)}" cy="${f1(topY)}" rx="${f1(rx)}" ry="${f1(ry)}" fill="${topFill}"${fillOpacityAttr} stroke="${edgeColor}" stroke-width="${edgeWidth}"/>`
      );
      if (rec.hasStudOnTop && !isOpaqueFull(topNeigh)) {
        const [, sy] = proj(vx + 0.5, y + 1 + studHeightL, vz + 0.5);
        partsSvg.push(
          `<path d="M ${f1(cx - studRx)} ${f1(sy)} L ${f1(cx - studRx)} ${f1(topY)} A ${f1(studRx)} ${f1(studRy)} 0 0 0 ${f1(cx + studRx)} ${f1(topY)} L ${f1(cx + studRx)} ${f1(sy)} Z" fill="${leftFill}"${fillOpacityAttr} stroke="${edgeColor}" stroke-width="${Math.max(0.6, edgeWidth * 0.7)}"/>`,
          `<ellipse cx="${f1(cx)}" cy="${f1(sy)}" rx="${f1(studRx)}" ry="${f1(studRy)}" fill="${shadeHex(topFill, 1.07)}"${fillOpacityAttr} stroke="${edgeColor}" stroke-width="${Math.max(0.6, edgeWidth * 0.7)}"/>`
        );
      }
      continue;
    }

    const hTop = rec.isFlat ? 0.52 : 1.0;
    const heightAt = (px: number, pz: number): number => {
      if (!rec.isSlope || rec.hasStudOnTop || !rec.slopeDirView) return hTop;
      const dot = (px - (vx + 0.5)) * rec.slopeDirView.vx + (pz - (vz + 0.5)) * rec.slopeDirView.vz;
      return dot > 0 ? 0.2 : 1.0;
    };

    const h00 = heightAt(vx, vz);
    const h10 = heightAt(vx + 1, vz);
    const h11 = heightAt(vx + 1, vz + 1);
    const h01 = heightAt(vx, vz + 1);

    const b10 = proj(vx + 1, y, vz);
    const b11 = proj(vx + 1, y, vz + 1);
    const b01 = proj(vx, y, vz + 1);

    const t00 = proj(vx, y + h00, vz);
    const t10 = proj(vx + 1, y + h10, vz);
    const t11 = proj(vx + 1, y + h11, vz + 1);
    const t01 = proj(vx, y + h01, vz + 1);

    const sameRight = rightNeigh?.brick.id === brick.id;
    const sameLeft = leftNeigh?.brick.id === brick.id;
    const backVxNeigh = cellMap.get(cellKey(vx - 1, y, vz));
    const backVzNeigh = cellMap.get(cellKey(vx, y, vz - 1));
    const sameBackVx = backVxNeigh?.brick.id === brick.id;
    const sameBackVz = backVzNeigh?.brick.id === brick.id;

    // Left-front (+vz) face
    if (!sameLeft && (!isOpaqueFull(leftNeigh) || isNew)) {
      partsSvg.push(
        `<polygon points="${ptStr([b01, b11, t11, t01])}" fill="${leftFill}"${fillOpacityAttr} stroke="none"/>`
      );
    }

    // Right-front (+vx) face
    if (!sameRight && (!isOpaqueFull(rightNeigh) || isNew)) {
      partsSvg.push(
        `<polygon points="${ptStr([b11, b10, t10, t11])}" fill="${rightFill}"${fillOpacityAttr} stroke="none"/>`
      );
    }

    // Top (+Y) face
    if (!isOpaqueFull(topNeigh) || isNew) {
      partsSvg.push(
        `<polygon points="${ptStr([t00, t10, t11, t01])}" fill="${topFill}"${fillOpacityAttr} stroke="none"/>`
      );
    }

    // Draw clean perimeter seams only where neighboring cell is NOT part of the same brick
    const edgeSeg = (a: [number, number], b: [number, number]) => {
      partsSvg.push(
        `<line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}" stroke="${edgeColor}" stroke-width="${edgeWidth}" stroke-linecap="round"/>`
      );
    };

    if (!sameBackVz) edgeSeg(t00, t10);
    if (!sameBackVx) edgeSeg(t00, t01);
    if (!sameRight) edgeSeg(t10, t11);
    if (!sameLeft) edgeSeg(t01, t11);

    // Vertical corner edges of the brick
    if (!sameLeft && !sameBackVx) edgeSeg(b01, t01);
    if (!sameLeft && !sameRight) edgeSeg(b11, t11);
    if (!sameRight && !sameBackVz) edgeSeg(b10, t10);
    // Bottom front edges
    if (!sameLeft) edgeSeg(b01, b11);
    if (!sameRight) edgeSeg(b11, b10);

    // Draw standard top stud on this cell if uncovered
    if (rec.hasStudOnTop && !isOpaqueFull(topNeigh)) {
      const [bx, by] = proj(vx + 0.5, y + 1, vz + 0.5);
      const [, sy] = proj(vx + 0.5, y + 1 + studHeightL, vz + 0.5);
      partsSvg.push(
        `<path d="M ${f1(bx - studRx)} ${f1(sy)} L ${f1(bx - studRx)} ${f1(by)} A ${f1(studRx)} ${f1(studRy)} 0 0 0 ${f1(bx + studRx)} ${f1(by)} L ${f1(bx + studRx)} ${f1(sy)} Z" fill="${leftFill}"${fillOpacityAttr} stroke="${edgeColor}" stroke-width="${Math.max(0.55, edgeWidth * 0.65)}"/>`,
        `<ellipse cx="${f1(bx)}" cy="${f1(sy)}" rx="${f1(studRx)}" ry="${f1(studRy)}" fill="${shadeHex(topFill, 1.07)}"${fillOpacityAttr} stroke="${edgeColor}" stroke-width="${Math.max(0.55, edgeWidth * 0.65)}"/>`
      );
    }
  }

  // Handle j1x2 Nikoichi centered stud (placed at midpoint of its 2 cells)
  for (const rec of records) {
    if (!getPartById(rec.brick.partId).hasCenteredHalfStud) continue;
    const spec = getRotatedPartSpec(rec.brick.partId, rec.brick.rotation);
    const firstCell = spec.cells[0];
    const rotatedFirst = rotateCell(rec.brick.x + firstCell.dx, rec.brick.z + firstCell.dz, viewAngleDeg);
    if (rec.vx !== rotatedFirst.vx || rec.vz !== rotatedFirst.vz) continue;

    const c0 = rotateCell(rec.brick.x + spec.cells[0].dx, rec.brick.z + spec.cells[0].dz, viewAngleDeg);
    const c1 = rotateCell(rec.brick.x + spec.cells[1].dx, rec.brick.z + spec.cells[1].dz, viewAngleDeg);
    const mx = (c0.vx + c1.vx) * 0.5 + 0.5;
    const mz = (c0.vz + c1.vz) * 0.5 + 0.5;
    const [bx, by] = proj(mx, rec.y + 1, mz);
    const [, sy] = proj(mx, rec.y + 1 + studHeightL, mz);
    const edgeColor = rec.isNew ? '#dc2626' : '#334155';
    partsSvg.push(
      `<path d="M ${f1(bx - studRx)} ${f1(sy)} L ${f1(bx - studRx)} ${f1(by)} A ${f1(studRx)} ${f1(studRy)} 0 0 0 ${f1(bx + studRx)} ${f1(by)} L ${f1(bx + studRx)} ${f1(sy)} Z" fill="${shadeHex(rec.baseColorHex, 0.85)}" stroke="${edgeColor}" stroke-width="0.7"/>`,
      `<ellipse cx="${f1(bx)}" cy="${f1(sy)}" rx="${f1(studRx)}" ry="${f1(studRy)}" fill="${shadeHex(rec.baseColorHex, 1.08)}" stroke="${edgeColor}" stroke-width="0.7"/>`
    );
  }

  // 3. Draw crisp downward placement arrows above each brick added in this step
  if (!isBaseplateStep) {
    for (const b of activeStepBricks) {
      const cells = getBrickOccupiedCells(b);
      let svx = 0;
      let svz = 0;
      for (const c of cells) {
        const rot = rotateCell(c.x, c.z, viewAngleDeg);
        svx += rot.vx + 0.5;
        svz += rot.vz + 0.5;
      }
      const cvx = svx / Math.max(1, cells.length);
      const cvz = svz / Math.max(1, cells.length);
      const [ax, ay] = proj(cvx, b.y + 1.4, cvz);

      const shaftTop = ay - 15;
      const tipY = ay - 2;
      const headY = ay - 7;
      partsSvg.push(
        `<g>` +
          `<path d="M ${f1(ax)} ${f1(shaftTop)} L ${f1(ax)} ${f1(tipY)} M ${f1(ax - 4)} ${f1(headY)} L ${f1(ax)} ${f1(tipY)} L ${f1(ax + 4)} ${f1(headY)}" fill="none" stroke="#ffffff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>` +
          `<path d="M ${f1(ax)} ${f1(shaftTop)} L ${f1(ax)} ${f1(tipY)} M ${f1(ax - 4)} ${f1(headY)} L ${f1(ax)} ${f1(tipY)} L ${f1(ax + 4)} ${f1(headY)}" fill="none" stroke="#ef4444" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>` +
          `</g>`
      );
    }
  }

  const svg = `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" class="iso-diagram">${partsSvg.join('')}</svg>`;
  return { svg, viewAngleDeg, width, height };
}
