export type PartCategory = 'basic' | 'corner' | 'round' | 'slope' | 'flat' | 'special';

export type Rotation90 = 0 | 1 | 2 | 3;

export type BaseplateOption = 'none' | '10x10' | '20x20';

export interface CellOffset {
  dx: number;
  dz: number;
}

export interface NanoPartDef {
  id: string;
  nameJa: string;
  nameEn: string;
  codeName: string;
  codeNameEn?: string;
  category: PartCategory;
  /** Unrotated width in studs (X) */
  width: number;
  /** Unrotated depth in studs (Z) */
  depth: number;
  /** Occupied cells relative to (0,0) in unrotated orientation */
  cells: CellOffset[];
  /** Cells that carry an upward interlocking stud in unrotated orientation */
  studCells: CellOffset[];
  /** Number of unique rotations (1 for symmetric square/round, 2 for rectangles, 4 for L-corner/slopes) */
  symmetryRotations: 1 | 2 | 4;
  /** Optional slope direction in unrotated orientation (+X means high on x=0, sloping down toward +X) */
  slopeDirection?: 'posX';
  /** True for 1x2 centered single-stud "nikoichi" half-pitch offset part */
  hasCenteredHalfStud?: boolean;
  /** Structural preference weight in solver */
  solverPriority: number;
  /** Description shown in the Kawada parts catalog modal */
  descriptionJa: string;
  descriptionEn: string;
}

function makeRectCells(w: number, d: number): CellOffset[] {
  const out: CellOffset[] = [];
  for (let dx = 0; dx < w; dx++) {
    for (let dz = 0; dz < d; dz++) {
      out.push({ dx, dz });
    }
  }
  return out;
}

export const NANOBLOCK_PARTS: NanoPartDef[] = [
  // Basic Bricks
  {
    id: 'b2x8',
    nameJa: '2×8 基本ブロック',
    nameEn: '2×8 Brick',
    codeName: '1/2A2',
    category: 'basic',
    width: 8,
    depth: 2,
    cells: makeRectCells(8, 2),
    studCells: makeRectCells(8, 2),
    symmetryRotations: 2,
    solverPriority: 92,
    descriptionJa: '大型モデルや土台の骨組み・強度確保に使われるロングブロック（通称 1/2A2）。',
    descriptionEn: 'Long structural brick (code 1/2A2) ideal for framing and reinforcing large models.',
  },
  {
    id: 'b2x6',
    nameJa: '2×6 基本ブロック',
    nameEn: '2×6 Brick',
    codeName: '2×6',
    category: 'basic',
    width: 6,
    depth: 2,
    cells: makeRectCells(6, 2),
    studCells: makeRectCells(6, 2),
    symmetryRotations: 2,
    solverPriority: 94,
    descriptionJa: '中〜大型モデルの安定した構造連結に便利な幅広ブロック。',
    descriptionEn: 'Wide structural brick for sturdy span bridging in medium to large builds.',
  },
  {
    id: 'b2x4',
    nameJa: '2×4 基本ブロック',
    nameEn: '2×4 Brick',
    codeName: '1/2A',
    category: 'basic',
    width: 4,
    depth: 2,
    cells: makeRectCells(4, 2),
    studCells: makeRectCells(4, 2),
    symmetryRotations: 2,
    solverPriority: 100,
    descriptionJa: 'ナノブロックで最も代表的な標準ブロック（通称 1/2A）。相互ロックの要。',
    descriptionEn: 'The classic standard NanoBlock brick (code 1/2A), essential for strong cross-seam interlocking.',
  },
  {
    id: 'b2x3',
    nameJa: '2×3 基本ブロック',
    nameEn: '2×3 Brick',
    codeName: '2×3',
    category: 'basic',
    width: 3,
    depth: 2,
    cells: makeRectCells(3, 2),
    studCells: makeRectCells(3, 2),
    symmetryRotations: 2,
    solverPriority: 97,
    descriptionJa: '奇数幅の連結や互い違いの組積に使いやすいブロック。',
    descriptionEn: 'Versatile brick for odd-width spans and staggered interlocking layers.',
  },
  {
    id: 'b2x2',
    nameJa: '2×2 基本ブロック',
    nameEn: '2×2 Brick',
    codeName: '1/2B',
    category: 'basic',
    width: 2,
    depth: 2,
    cells: makeRectCells(2, 2),
    studCells: makeRectCells(2, 2),
    symmetryRotations: 1,
    solverPriority: 96,
    descriptionJa: '正方形の安定感がある基本ブロック（通称 1/2B）。',
    descriptionEn: 'Balanced square standard brick (code 1/2B) for solid cores and corners.',
  },
  {
    id: 'b1x8',
    nameJa: '1×8 基本ブロック',
    nameEn: '1×8 Brick',
    codeName: '1×8',
    category: 'basic',
    width: 8,
    depth: 1,
    cells: makeRectCells(8, 1),
    studCells: makeRectCells(8, 1),
    symmetryRotations: 2,
    solverPriority: 84,
    descriptionJa: '長い直線ラインや外壁の一体化に使われる1列ロングパーツ。',
    descriptionEn: 'Long single-row brick for continuous outer walls and straight beams.',
  },
  {
    id: 'b1x6',
    nameJa: '1×6 基本ブロック',
    nameEn: '1×6 Brick',
    codeName: '1×6',
    category: 'basic',
    width: 6,
    depth: 1,
    cells: makeRectCells(6, 1),
    studCells: makeRectCells(6, 1),
    symmetryRotations: 2,
    solverPriority: 87,
    descriptionJa: '長めの壁面や梁を作るための1列ブロック。',
    descriptionEn: 'Single-row brick for building long wall runs and spans.',
  },
  {
    id: 'b1x4',
    nameJa: '1×4 基本ブロック',
    nameEn: '1×4 Brick',
    codeName: '1×4',
    category: 'basic',
    width: 4,
    depth: 1,
    cells: makeRectCells(4, 1),
    studCells: makeRectCells(4, 1),
    symmetryRotations: 2,
    solverPriority: 93,
    descriptionJa: '壁面・側面・直線の補強に多用される標準1列ブロック。',
    descriptionEn: 'Standard single-row brick frequently used for wall faces and straight edge reinforcement.',
  },
  {
    id: 'b1x3',
    nameJa: '1×3 基本ブロック',
    nameEn: '1×3 Brick',
    codeName: '1×3',
    category: 'basic',
    width: 3,
    depth: 1,
    cells: makeRectCells(3, 1),
    studCells: makeRectCells(3, 1),
    symmetryRotations: 2,
    solverPriority: 91,
    descriptionJa: '変則的な長さ調整や継ぎ目跨ぎに重宝する3ポッチブロック。',
    descriptionEn: '3-stud brick useful for irregular length adjustments and bridging seams.',
  },
  {
    id: 'b1x2',
    nameJa: '1×2 基本ブロック',
    nameEn: '1×2 Brick',
    codeName: '1×2',
    category: 'basic',
    width: 2,
    depth: 1,
    cells: makeRectCells(2, 1),
    studCells: makeRectCells(2, 1),
    symmetryRotations: 2,
    solverPriority: 88,
    descriptionJa: '細かい隙間や段差の接続に頻繁に使う基本2ポッチブロック。',
    descriptionEn: 'Basic 2-stud brick widely used for tight gaps and stepped transitions.',
  },
  {
    id: 'b1x1',
    nameJa: '1×1 基本ブロック',
    nameEn: '1×1 Brick',
    codeName: '1×1',
    category: 'basic',
    width: 1,
    depth: 1,
    cells: [{ dx: 0, dz: 0 }],
    studCells: [{ dx: 0, dz: 0 }],
    symmetryRotations: 1,
    solverPriority: 40,
    descriptionJa: '最小単位（4×4×5 mm）。細かいディテールや色分け表現に必須。',
    descriptionEn: 'Smallest unit (4×4×5 mm), essential for fine details and pixel-level color accents.',
  },

  // Corner
  {
    id: 'c2x2_L',
    nameJa: '2×2 L字コーナー',
    nameEn: '2×2 L-Corner Brick',
    codeName: 'L字',
    codeNameEn: 'L',
    category: 'corner',
    width: 2,
    depth: 2,
    cells: [
      { dx: 0, dz: 0 },
      { dx: 1, dz: 0 },
      { dx: 0, dz: 1 },
    ],
    studCells: [
      { dx: 0, dz: 0 },
      { dx: 1, dz: 0 },
      { dx: 0, dz: 1 },
    ],
    symmetryRotations: 4,
    solverPriority: 90,
    descriptionJa: '直角の角を1パーツで連結し、外周と内部を同時に固定できるL字パーツ。',
    descriptionEn: 'L-shaped corner brick that ties 90° corners together across both perimeter and interior.',
  },

  // Round
  {
    id: 'r1x1',
    nameJa: '1×1 丸ブロック',
    nameEn: '1×1 Round Brick',
    codeName: '1×1R',
    category: 'round',
    width: 1,
    depth: 1,
    cells: [{ dx: 0, dz: 0 }],
    studCells: [{ dx: 0, dz: 0 }],
    symmetryRotations: 1,
    solverPriority: 38,
    descriptionJa: '円柱状の1×1パーツ。支柱、目、細かい丸み表現に最適。',
    descriptionEn: 'Cylindrical 1×1 brick ideal for pillars, eyes, and small rounded details.',
  },
  {
    id: 'r2x2',
    nameJa: '2×2 丸ブロック',
    nameEn: '2×2 Round Brick',
    codeName: '2×2R',
    category: 'round',
    width: 2,
    depth: 2,
    cells: makeRectCells(2, 2),
    studCells: makeRectCells(2, 2),
    symmetryRotations: 1,
    solverPriority: 70,
    descriptionJa: '2×2サイズの円柱パーツ。ドームや太い柱、車輪の表現に使用。',
    descriptionEn: '2×2 cylindrical brick used for domes, thick columns, and wheels.',
  },

  // Slopes
  {
    id: 's1x2',
    nameJa: '1×2 スロープ',
    nameEn: '1×2 Slope Brick',
    codeName: '1×2斜',
    codeNameEn: '1×2S',
    category: 'slope',
    width: 2,
    depth: 1,
    cells: [
      { dx: 0, dz: 0 },
      { dx: 1, dz: 0 },
    ],
    studCells: [{ dx: 0, dz: 0 }],
    symmetryRotations: 4,
    slopeDirection: 'posX',
    solverPriority: 65,
    descriptionJa: '片側に傾斜がついたスロープ部品。屋根やなめらかな輪郭表現に使用（傾斜面上にポッチなし）。',
    descriptionEn: 'Angled slope brick for roofs and smooth contours (no stud on the sloped face).',
  },
  {
    id: 's2x2',
    nameJa: '2×2 スロープ',
    nameEn: '2×2 Slope Brick',
    codeName: '2×2斜',
    codeNameEn: '2×2S',
    category: 'slope',
    width: 2,
    depth: 2,
    cells: makeRectCells(2, 2),
    studCells: [
      { dx: 0, dz: 0 },
      { dx: 0, dz: 1 },
    ],
    symmetryRotations: 4,
    slopeDirection: 'posX',
    solverPriority: 66,
    descriptionJa: '2列幅の立体スロープ部品。屋根面や流線形の仕上げに最適。',
    descriptionEn: '2-stud-wide slope brick ideal for larger roof pitches and streamlined surfaces.',
  },

  // Flat / Studless Tiles
  {
    id: 'f1x1',
    nameJa: '1×1 フラット',
    nameEn: '1×1 Flat Tile',
    codeName: '1×1F',
    category: 'flat',
    width: 1,
    depth: 1,
    cells: [{ dx: 0, dz: 0 }],
    studCells: [],
    symmetryRotations: 1,
    solverPriority: 30,
    descriptionJa: '上面にポッチがない仕上げ用フラットパーツ（上に通常パーツを積めません）。',
    descriptionEn: 'Studless 1×1 finishing tile (standard bricks cannot stack on top).',
  },
  {
    id: 'f1x2',
    nameJa: '1×2 フラット',
    nameEn: '1×2 Flat Tile',
    codeName: '1×2F',
    category: 'flat',
    width: 2,
    depth: 1,
    cells: makeRectCells(2, 1),
    studCells: [],
    symmetryRotations: 2,
    solverPriority: 34,
    descriptionJa: '2ポッチ分の滑らかな仕上げ用フラットパーツ。',
    descriptionEn: 'Smooth 1×2 studless finishing tile.',
  },
  {
    id: 'f1x4',
    nameJa: '1×4 フラット',
    nameEn: '1×4 Flat Tile',
    codeName: '1×4F',
    category: 'flat',
    width: 4,
    depth: 1,
    cells: makeRectCells(4, 1),
    studCells: [],
    symmetryRotations: 2,
    solverPriority: 35,
    descriptionJa: '4ポッチ分の直線仕上げ用フラットパーツ。',
    descriptionEn: 'Linear 1×4 studless finishing tile.',
  },
  {
    id: 'f2x2',
    nameJa: '2×2 フラット',
    nameEn: '2×2 Flat Tile',
    codeName: '2×2F',
    category: 'flat',
    width: 2,
    depth: 2,
    cells: makeRectCells(2, 2),
    studCells: [],
    symmetryRotations: 1,
    solverPriority: 36,
    descriptionJa: '2×2の正方形フラット仕上げパーツ。',
    descriptionEn: 'Square 2×2 studless finishing tile.',
  },
  {
    id: 'f2x4',
    nameJa: '2×4 フラット',
    nameEn: '2×4 Flat Tile',
    codeName: '2×4F',
    category: 'flat',
    width: 4,
    depth: 2,
    cells: makeRectCells(4, 2),
    studCells: [],
    symmetryRotations: 2,
    solverPriority: 37,
    descriptionJa: '2×4の広い天面をツルッと仕上げるフラットパーツ。',
    descriptionEn: 'Wide 2×4 studless tile for clean top surfaces.',
  },

  // Special: Nikoichi (1x2 centered single stud)
  {
    id: 'j1x2',
    nameJa: '1×2 ニコイチ (中央1ポッチ)',
    nameEn: '1×2 Center-Stud Offset',
    codeName: 'ニコイチ',
    codeNameEn: '1×2C',
    category: 'special',
    width: 2,
    depth: 1,
    cells: [
      { dx: 0, dz: 0 },
      { dx: 1, dz: 0 },
    ],
    studCells: [],
    symmetryRotations: 2,
    hasCenteredHalfStud: true,
    solverPriority: 20,
    descriptionJa: '1×2サイズの中央にポッチが1つだけ付いた特殊パーツ。手動調整で0.5ポッチずらし表現が可能。',
    descriptionEn: 'Special 1×2 brick with a single centered stud, enabling 0.5-stud offset detailing.',
  },
];

export const PARTS_BY_ID: Record<string, NanoPartDef> = Object.fromEntries(
  NANOBLOCK_PARTS.map((p) => [p.id, p])
);

export function getPartById(partId: string): NanoPartDef {
  return PARTS_BY_ID[partId] ?? PARTS_BY_ID['b1x1'];
}

export interface RotatedPartSpec {
  part: NanoPartDef;
  rotation: Rotation90;
  width: number;
  depth: number;
  cells: CellOffset[];
  studCells: CellOffset[];
  /** For slopes, normalized vector of slope downward direction in (x, z) */
  slopeDownDir?: { x: number; z: number };
}

function rotatePoint(dx: number, dz: number, rotation: Rotation90): CellOffset {
  switch (rotation) {
    case 0:
      return { dx, dz };
    case 1:
      return { dx: -dz, dz: dx };
    case 2:
      return { dx: -dx, dz: -dz };
    case 3:
      return { dx: dz, dz: -dx };
  }
}

const rotatedSpecCache = new Map<string, RotatedPartSpec>();

/**
 * Returns rotated cell & stud offsets normalized so that min(dx) = 0 and min(dz) = 0.
 * Shifting both `cells` and `studCells` by the exact same (-minX, -minZ) guarantees
 * canonical anchoring from any brick's (x, y, z) coordinate.
 */
export function getRotatedPartSpec(partId: string, rotation: Rotation90): RotatedPartSpec {
  const effectiveRot = (rotation % 4) as Rotation90;
  const key = `${partId}:${effectiveRot}`;
  const cached = rotatedSpecCache.get(key);
  if (cached) return cached;

  const part = getPartById(partId);
  const rawCells = part.cells.map((c) => rotatePoint(c.dx, c.dz, effectiveRot));
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (const c of rawCells) {
    if (c.dx < minX) minX = c.dx;
    if (c.dz < minZ) minZ = c.dz;
    if (c.dx > maxX) maxX = c.dx;
    if (c.dz > maxZ) maxZ = c.dz;
  }

  const cells = rawCells.map((c) => ({ dx: c.dx - minX, dz: c.dz - minZ }));
  const studCells = part.studCells.map((s) => {
    const r = rotatePoint(s.dx, s.dz, effectiveRot);
    return { dx: r.dx - minX, dz: r.dz - minZ };
  });

  let slopeDownDir: { x: number; z: number } | undefined;
  if (part.slopeDirection === 'posX') {
    const dir = rotatePoint(1, 0, effectiveRot);
    slopeDownDir = { x: dir.dx, z: dir.dz };
  }

  const spec: RotatedPartSpec = {
    part,
    rotation: effectiveRot,
    width: maxX - minX + 1,
    depth: maxZ - minZ + 1,
    cells,
    studCells,
    slopeDownDir,
  };
  rotatedSpecCache.set(key, spec);
  return spec;
}

export interface GridCoord {
  x: number;
  y: number;
  z: number;
}

export function getBrickOccupiedCells(
  brick: { partId: string; x: number; y: number; z: number; rotation: Rotation90 }
): GridCoord[] {
  const spec = getRotatedPartSpec(brick.partId, brick.rotation);
  return spec.cells.map((c) => ({
    x: brick.x + c.dx,
    y: brick.y,
    z: brick.z + c.dz,
  }));
}

export function getBrickStudCells(
  brick: { partId: string; x: number; y: number; z: number; rotation: Rotation90 }
): GridCoord[] {
  const spec = getRotatedPartSpec(brick.partId, brick.rotation);
  return spec.studCells.map((s) => ({
    x: brick.x + s.dx,
    y: brick.y,
    z: brick.z + s.dz,
  }));
}

export function getValidRotations(partId: string): Rotation90[] {
  const part = getPartById(partId);
  if (part.symmetryRotations === 1) return [0];
  if (part.symmetryRotations === 2) return [0, 1];
  return [0, 1, 2, 3];
}

export function getBaseplateSize(option: BaseplateOption): number {
  if (option === '10x10') return 10;
  if (option === '20x20') return 20;
  return 0;
}
