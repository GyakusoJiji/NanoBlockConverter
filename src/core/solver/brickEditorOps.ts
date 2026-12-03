import {
  getBrickOccupiedCells,
  getBrickStudCells,
  getPartById,
  getRotatedPartSpec,
  getValidRotations,
  Rotation90,
} from '../nanoblock/catalog';
import { PlacedBrick } from './types';

export interface BrickEditResult {
  bricks: PlacedBrick[];
  targetBrickId: string;
  replacedBrickCount: number;
  generatedReplacementCount: number;
  removedOnlyCount: number;
}

export interface AutoResolveOptions {
  autoReplace: boolean;
  useCornerBricks: boolean;
}

export interface BrickClipboardData {
  partId: string;
  colorId: string;
  rotation: Rotation90;
  sourceX: number;
  sourceY: number;
  sourceZ: number;
}

const STANDARD_RETILE_CANDIDATES = [
  'b2x4',
  'b2x3',
  'b2x2',
  'b1x4',
  'b1x3',
  'b2x6',
  'b1x2',
  'c2x2_L',
  'b1x6',
  'b2x8',
  'b1x8',
  'b1x1',
];

const FLAT_RETILE_CANDIDATES = ['f2x4', 'f2x2', 'f1x4', 'f1x2', 'f1x1'];

interface SurvivingCellInfo {
  x: number;
  z: number;
  colorId: string;
  isAutoSupport: boolean;
  isFlat: boolean;
}

function xzKey(x: number, z: number): string {
  return `${x},${z}`;
}

export function normalizeBrickRotation(partId: string, rotation: Rotation90): Rotation90 {
  const part = getPartById(partId);
  return (((rotation % part.symmetryRotations) + part.symmetryRotations) %
    part.symmetryRotations) as Rotation90;
}

/**
 * Re-tiles a set of disconnected or partial surviving cells on a single layer
 * without overlapping any blocked cells (e.g., the newly placed/resized target brick).
 */
function retileSurvivingCells(
  allBricksForContext: PlacedBrick[],
  layerY: number,
  survivingCells: SurvivingCellInfo[],
  blockedXZ: Set<string>,
  useCornerBricks: boolean,
  idPrefix: string
): PlacedBrick[] {
  if (survivingCells.length === 0) return [];

  const cellMap = new Map<string, SurvivingCellInfo>();
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const sc of survivingCells) {
    const k = xzKey(sc.x, sc.z);
    if (blockedXZ.has(k)) continue;
    cellMap.set(k, sc);
    if (sc.x < minX) minX = sc.x;
    if (sc.x > maxX) maxX = sc.x;
    if (sc.z < minZ) minZ = sc.z;
    if (sc.z > maxZ) maxZ = sc.z;
  }

  if (cellMap.size === 0) return [];

  // Map studs below and required studs above for structural preference
  const belowStudOwner = new Map<string, string>();
  if (layerY > 0) {
    for (const lb of allBricksForContext) {
      if (lb.y === layerY - 1) {
        for (const s of getBrickStudCells(lb)) {
          belowStudOwner.set(xzKey(s.x, s.z), lb.id);
        }
      }
    }
  }

  const requiredStudsAbove = new Set<string>();
  for (const ub of allBricksForContext) {
    if (ub.y === layerY + 1) {
      for (const c of getBrickOccupiedCells(ub)) {
        requiredStudsAbove.add(xzKey(c.x, c.z));
      }
    }
  }

  const covered = new Set<string>();
  const result: PlacedBrick[] = [];
  let seq = 0;

  for (let z = minZ; z <= maxZ; z++) {
    for (let x = minX; x <= maxX; x++) {
      const k = xzKey(x, z);
      const seed = cellMap.get(k);
      if (!seed || covered.has(k)) continue;

      const candidateList = seed.isFlat
        ? FLAT_RETILE_CANDIDATES
        : STANDARD_RETILE_CANDIDATES.filter((id) =>
            id === 'c2x2_L' ? useCornerBricks : true
          );

      const pickBest = (requireSupportIfUpper: boolean) => {
        let best: {
          partId: string;
          rotation: Rotation90;
          bx: number;
          bz: number;
          score: number;
        } | null = null;

        for (const partId of candidateList) {
          for (const rot of getValidRotations(partId)) {
            const spec = getRotatedPartSpec(partId, rot);
            for (const anchor of spec.cells) {
              const bx = x - anchor.dx;
              const bz = z - anchor.dz;

              let valid = true;
              let supported = 0;
              const belowSet = new Set<string>();

              for (const c of spec.cells) {
                const ck = xzKey(bx + c.dx, bz + c.dz);
                const info = cellMap.get(ck);
                if (
                  !info ||
                  covered.has(ck) ||
                  blockedXZ.has(ck) ||
                  info.colorId !== seed.colorId ||
                  info.isAutoSupport !== seed.isAutoSupport ||
                  info.isFlat !== seed.isFlat
                ) {
                  valid = false;
                  break;
                }
                if (layerY > 0) {
                  const bo = belowStudOwner.get(ck);
                  if (bo) {
                    supported++;
                    belowSet.add(bo);
                  }
                }
              }

              if (!valid) continue;
              if (requireSupportIfUpper && layerY > 0 && supported === 0) continue;

              // Prefer keeping upward studs where layerY+1 has bricks resting
              let missingAboveStuds = 0;
              if (!seed.isFlat) {
                const studSet = new Set(spec.studCells.map((s) => xzKey(bx + s.dx, bz + s.dz)));
                for (const c of spec.cells) {
                  const ck = xzKey(bx + c.dx, bz + c.dz);
                  if (requiredStudsAbove.has(ck) && !studSet.has(ck)) {
                    missingAboveStuds++;
                  }
                }
              }

              const score =
                spec.cells.length * 14 +
                Math.max(0, belowSet.size - 1) * 24 -
                missingAboveStuds * 40 +
                (partId === 'b1x1' || partId === 'f1x1' ? -25 : 0);

              if (!best || score > best.score) {
                best = { partId, rotation: rot, bx, bz, score };
              }
            }
          }
        }

        return best;
      };

      const chosen = pickBest(true) ?? pickBest(false);
      if (chosen) {
        const spec = getRotatedPartSpec(chosen.partId, chosen.rotation);
        for (const c of spec.cells) {
          covered.add(xzKey(chosen.bx + c.dx, chosen.bz + c.dz));
        }
        result.push({
          id: `${idPrefix}_${layerY}_${seq++}`,
          partId: chosen.partId,
          x: chosen.bx,
          y: layerY,
          z: chosen.bz,
          rotation: chosen.rotation,
          colorId: seed.colorId,
          isAutoSupport: seed.isAutoSupport || undefined,
        });
      }
    }
  }

  return result;
}

/**
 * Inserts or updates `targetBrick` and, when `options.autoReplace` is enabled,
 * automatically carves and re-tiles any interfering bricks on `targetBrick.y`.
 */
export function upsertBrickWithAutoResolve(
  allBricks: PlacedBrick[],
  rawTargetBrick: PlacedBrick,
  options: AutoResolveOptions
): BrickEditResult {
  const targetBrick: PlacedBrick = {
    ...rawTargetBrick,
    y: Math.max(0, rawTargetBrick.y),
    rotation: normalizeBrickRotation(rawTargetBrick.partId, rawTargetBrick.rotation),
  };

  const exists = allBricks.some((b) => b.id === targetBrick.id);
  const baseList = exists
    ? allBricks.map((b) => (b.id === targetBrick.id ? targetBrick : b))
    : [...allBricks, targetBrick];

  if (!options.autoReplace) {
    return {
      bricks: baseList,
      targetBrickId: targetBrick.id,
      replacedBrickCount: 0,
      generatedReplacementCount: 0,
      removedOnlyCount: 0,
    };
  }

  const targetCells = new Set<string>(
    getBrickOccupiedCells(targetBrick).map((c) => xzKey(c.x, c.z))
  );

  const colliding: PlacedBrick[] = [];
  const nonColliding: PlacedBrick[] = [];

  for (const b of baseList) {
    if (b.id === targetBrick.id) continue;
    if (b.y !== targetBrick.y) {
      nonColliding.push(b);
      continue;
    }
    const hits = getBrickOccupiedCells(b).some((c) => targetCells.has(xzKey(c.x, c.z)));
    if (hits) {
      colliding.push(b);
    } else {
      nonColliding.push(b);
    }
  }

  if (colliding.length === 0) {
    return {
      bricks: baseList,
      targetBrickId: targetBrick.id,
      replacedBrickCount: 0,
      generatedReplacementCount: 0,
      removedOnlyCount: 0,
    };
  }

  // Blocked XZ cells on targetBrick.y: targetBrick itself + untouched bricks on targetBrick.y
  const blockedXZ = new Set<string>(targetCells);
  for (const nb of nonColliding) {
    if (nb.y === targetBrick.y) {
      for (const c of getBrickOccupiedCells(nb)) {
        blockedXZ.add(xzKey(c.x, c.z));
      }
    }
  }

  const survivingCells: SurvivingCellInfo[] = [];
  let removedOnlyCount = 0;

  for (const cb of colliding) {
    const part = getPartById(cb.partId);
    const isFlat = part.category === 'flat';
    const rem = getBrickOccupiedCells(cb).filter((c) => !targetCells.has(xzKey(c.x, c.z)));
    if (rem.length === 0) {
      removedOnlyCount++;
    } else {
      for (const c of rem) {
        survivingCells.push({
          x: c.x,
          z: c.z,
          colorId: cb.colorId,
          isAutoSupport: Boolean(cb.isAutoSupport),
          isFlat,
        });
      }
    }
  }

  const idPrefix = `nb_rep_${Date.now() % 100000}`;
  const contextBricks = [...nonColliding, targetBrick];
  const replacements = retileSurvivingCells(
    contextBricks,
    targetBrick.y,
    survivingCells,
    blockedXZ,
    options.useCornerBricks,
    idPrefix
  );

  return {
    bricks: [...nonColliding, targetBrick, ...replacements],
    targetBrickId: targetBrick.id,
    replacedBrickCount: colliding.length,
    generatedReplacementCount: replacements.length,
    removedOnlyCount,
  };
}

export function updateBrickWithAutoResolve(
  allBricks: PlacedBrick[],
  brickId: string,
  patch: Partial<PlacedBrick>,
  options: AutoResolveOptions
): BrickEditResult | null {
  const existing = allBricks.find((b) => b.id === brickId);
  if (!existing) return null;
  const nextPartId = patch.partId ?? existing.partId;
  const nextRot = normalizeBrickRotation(nextPartId, patch.rotation ?? existing.rotation);
  const updated: PlacedBrick = {
    ...existing,
    ...patch,
    partId: nextPartId,
    rotation: nextRot,
    y: Math.max(0, patch.y ?? existing.y),
  };
  return upsertBrickWithAutoResolve(allBricks, updated, options);
}

export function moveBrickWithAutoResolve(
  allBricks: PlacedBrick[],
  brickId: string,
  dx: number,
  dy: number,
  dz: number,
  options: AutoResolveOptions
): BrickEditResult | null {
  const existing = allBricks.find((b) => b.id === brickId);
  if (!existing) return null;
  const nextY = Math.max(0, existing.y + dy);
  return updateBrickWithAutoResolve(
    allBricks,
    brickId,
    { x: existing.x + dx, y: nextY, z: existing.z + dz },
    options
  );
}

/**
 * Splits a multi-cell brick into individual 1x1 bricks (or 1x1 flat tiles for flat parts)
 * so users can selectively recolor, delete, or reshape individual studs.
 */
export function splitBrickTo1x1(
  allBricks: PlacedBrick[],
  brickId: string
): { bricks: PlacedBrick[]; newSelectedId: string; pieceCount: number } | null {
  const target = allBricks.find((b) => b.id === brickId);
  if (!target) return null;
  const cells = getBrickOccupiedCells(target);
  if (cells.length <= 1) return null;

  const isFlat = getPartById(target.partId).category === 'flat';
  const unitPartId = isFlat ? 'f1x1' : 'b1x1';
  const stamp = Date.now() % 100000;

  const pieces: PlacedBrick[] = cells.map((c, idx) => ({
    id: `nb_split_${stamp}_${idx}`,
    partId: unitPartId,
    x: c.x,
    y: target.y,
    z: c.z,
    rotation: 0,
    colorId: target.colorId,
    isAutoSupport: target.isAutoSupport,
  }));

  const nextBricks = allBricks.flatMap((b) => (b.id === brickId ? pieces : [b]));
  return {
    bricks: nextBricks,
    newSelectedId: pieces[0].id,
    pieceCount: pieces.length,
  };
}

/**
 * Duplicates a brick cleanly: prefers stacking on y+1 above itself if free,
 * otherwise tries adjacent free positions on the same layer, falling back to y+1 with auto-resolve.
 */
export function duplicateBrickSmart(
  allBricks: PlacedBrick[],
  brickId: string,
  options: AutoResolveOptions
): BrickEditResult | null {
  const src = allBricks.find((b) => b.id === brickId);
  if (!src) return null;

  const occ = new Set<string>();
  for (const b of allBricks) {
    for (const c of getBrickOccupiedCells(b)) {
      occ.add(`${c.x},${c.y},${c.z}`);
    }
  }

  const spec = getRotatedPartSpec(src.partId, src.rotation);
  const canFitCleanly = (cx: number, cy: number, cz: number): boolean =>
    spec.cells.every((c) => !occ.has(`${cx + c.dx},${cy},${cz + c.dz}`));

  const candidates: Array<{ x: number; y: number; z: number }> = [
    { x: src.x, y: src.y + 1, z: src.z },
    { x: src.x + spec.width, y: src.y, z: src.z },
    { x: src.x - spec.width, y: src.y, z: src.z },
    { x: src.x, y: src.y, z: src.z + spec.depth },
    { x: src.x, y: src.y, z: src.z - spec.depth },
  ];

  // Check if y+1 has stud support from src (e.g. flats/slopes have partial or zero studs)
  const srcStuds = new Set(getBrickStudCells(src).map((s) => xzKey(s.x, s.z)));
  let chosen = candidates.find((cand) => {
    if (!canFitCleanly(cand.x, cand.y, cand.z)) return false;
    if (cand.y === src.y + 1) {
      return spec.cells.some((c) => srcStuds.has(xzKey(cand.x + c.dx, cand.z + c.dz)));
    }
    return true;
  });

  if (!chosen) {
    chosen = { x: src.x, y: src.y + 1, z: src.z };
  }

  const clone: PlacedBrick = {
    id: `nb_dup_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    partId: src.partId,
    x: chosen.x,
    y: chosen.y,
    z: chosen.z,
    rotation: src.rotation,
    colorId: src.colorId,
  };

  return upsertBrickWithAutoResolve(allBricks, clone, options);
}

/**
 * Pastes a copied brick near `anchor` (or the original copied coordinate if none is selected).
 * Prioritizes free + physically supported positions (stacking on y+1, then adjacent horizontal cells),
 * then collision-free positions, and finally falls back to y+1 with auto-resolve.
 */
export function pasteBrickSmart(
  allBricks: PlacedBrick[],
  clipboard: BrickClipboardData,
  anchor: { x: number; y: number; z: number } | null,
  options: AutoResolveOptions
): BrickEditResult {
  const ax = anchor ? anchor.x : clipboard.sourceX;
  const ay = Math.max(0, anchor ? anchor.y : clipboard.sourceY);
  const az = anchor ? anchor.z : clipboard.sourceZ;

  const occ = new Set<string>();
  const studsByLayer = new Set<string>();
  for (const b of allBricks) {
    for (const c of getBrickOccupiedCells(b)) {
      occ.add(`${c.x},${c.y},${c.z}`);
    }
    for (const s of getBrickStudCells(b)) {
      studsByLayer.add(`${s.x},${s.y},${s.z}`);
    }
  }

  const normRot = normalizeBrickRotation(clipboard.partId, clipboard.rotation);
  const spec = getRotatedPartSpec(clipboard.partId, normRot);

  const isFree = (cx: number, cy: number, cz: number): boolean =>
    spec.cells.every((c) => !occ.has(`${cx + c.dx},${cy},${cz + c.dz}`));

  const hasSupportAt = (cx: number, cy: number, cz: number): boolean => {
    if (cy === 0) return true;
    return spec.cells.some((c) => studsByLayer.has(`${cx + c.dx},${cy - 1},${cz + c.dz}`));
  };

  const candidates: Array<{ x: number; y: number; z: number }> = [
    { x: ax, y: ay + 1, z: az },
    { x: ax + spec.width, y: ay, z: az },
    { x: ax - spec.width, y: ay, z: az },
    { x: ax, y: ay, z: az + spec.depth },
    { x: ax, y: ay, z: az - spec.depth },
  ];

  // 1. Free AND physically supported
  let chosen = candidates.find(
    (cand) => isFree(cand.x, cand.y, cand.z) && hasSupportAt(cand.x, cand.y, cand.z)
  );
  // 2. Simply collision-free
  if (!chosen) {
    chosen = candidates.find((cand) => isFree(cand.x, cand.y, cand.z));
  }
  // 3. Fallback to (ax, ay + 1, az) with auto-resolve
  if (!chosen) {
    chosen = { x: ax, y: ay + 1, z: az };
  }

  const pasted: PlacedBrick = {
    id: `nb_paste_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    partId: clipboard.partId,
    x: chosen.x,
    y: chosen.y,
    z: chosen.z,
    rotation: normRot,
    colorId: clipboard.colorId,
  };

  return upsertBrickWithAutoResolve(allBricks, pasted, options);
}

/**
 * Resolves all pre-existing cell collisions across every layer by preserving newer bricks
 * (later in the array) and carving/re-tiling earlier overlapping bricks.
 */
export function resolveAllCollisions(
  allBricks: PlacedBrick[],
  useCornerBricks: boolean
): { bricks: PlacedBrick[]; resolvedCount: number } {
  // Process in reverse order so later bricks win cleanly
  let working: PlacedBrick[] = [];
  let totalResolved = 0;

  for (const brick of allBricks) {
    const res = upsertBrickWithAutoResolve(working, brick, {
      autoReplace: true,
      useCornerBricks,
    });
    working = res.bricks;
    totalResolved += res.replacedBrickCount;
  }

  return {
    bricks: working,
    resolvedCount: totalResolved,
  };
}

const VARIANT_GROUPS: string[][] = [
  ['b1x1', 'r1x1', 'f1x1'],
  ['b1x2', 's1x2', 'f1x2', 'j1x2'],
  ['b2x2', 'c2x2_L', 'r2x2', 's2x2', 'f2x2'],
  ['b1x3', 'b2x3'],
  ['b1x4', 'f1x4', 'b2x4', 'f2x4'],
  ['b1x6', 'b2x6'],
  ['b1x8', 'b2x8'],
];

/**
 * Returns closely related / same-footprint Kawada part IDs for quick 1-click shape switching.
 */
export function getQuickVariantPartIds(partId: string): string[] {
  for (const grp of VARIANT_GROUPS) {
    if (grp.includes(partId)) return grp;
  }
  return [partId];
}
