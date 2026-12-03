import {
  BaseplateOption,
  getBrickOccupiedCells,
  getBrickStudCells,
  getPartById,
  getRotatedPartSpec,
  getValidRotations,
  Rotation90,
} from '../nanoblock/catalog';
import { validateBuildability } from './buildability';
import { BuildabilityReport, PlacedBrick, SolverOptions, VoxelGrid } from './types';

export interface SolveResult {
  bricks: PlacedBrick[];
  report: BuildabilityReport;
  recommendedBaseplate?: BaseplateOption;
  stats: {
    autoSupportBricks: number;
    slopeBricks: number;
    roundBricks: number;
    flatBricks: number;
    hollowedVoxels: number;
    omittedInteriorBricks: number;
    savedBricks: number;
  };
}

const BASIC_AND_CORNER_CANDIDATES = [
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

const SUPPORT_CANDIDATES = ['b2x2', 'b1x4', 'b1x3', 'b1x2', 'b1x1'];

function cellKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

function isSafeSupportReduction(
  nextReport: BuildabilityReport,
  curReport: BuildabilityReport
): boolean {
  return (
    nextReport.isBuildable &&
    nextReport.collisionCount === 0 &&
    nextReport.floatingBrickIds.length === 0 &&
    nextReport.unsupportedBrickIds.length === 0 &&
    nextReport.disconnectedComponentCount <= curReport.disconnectedComponentCount &&
    nextReport.unstableCantileverIds.length <= curReport.unstableCantileverIds.length
  );
}

/**
 * Re-tiles basic/corner non-support bricks on a single layer, preferring real model studs
 * below so cantilevered overhangs can bridge onto real bricks and drop clear supports below.
 */
function rebridgeLayerIgnoringSupports(
  allBricks: PlacedBrick[],
  layerY: number,
  useCornerBricks: boolean
): PlacedBrick[] {
  if (layerY <= 0) return allBricks;

  const otherBricks = allBricks.filter((b) => b.y !== layerY);
  const layerBricks = allBricks.filter((b) => b.y === layerY);
  if (layerBricks.length === 0) return allBricks;

  const requiredStuds = new Set<string>();
  for (const ub of allBricks) {
    if (ub.y === layerY + 1) {
      for (const c of getBrickOccupiedCells(ub)) {
        requiredStuds.add(`${c.x},${c.z}`);
      }
    }
  }

  const keepBricks: PlacedBrick[] = [];
  const covered = new Set<string>();
  const cellColor = new Map<string, string>();
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;

  for (const b of layerBricks) {
    const part = getPartById(b.partId);
    if (b.isAutoSupport || (part.category !== 'basic' && part.category !== 'corner')) {
      keepBricks.push(b);
      for (const c of getBrickOccupiedCells(b)) {
        covered.add(`${c.x},${c.z}`);
      }
      continue;
    }
    for (const c of getBrickOccupiedCells(b)) {
      const k = `${c.x},${c.z}`;
      cellColor.set(k, b.colorId);
      if (c.x < minX) minX = c.x;
      if (c.x > maxX) maxX = c.x;
      if (c.z < minZ) minZ = c.z;
      if (c.z > maxZ) maxZ = c.z;
    }
  }

  if (cellColor.size === 0) return allBricks;

  const belowAllStudOwner = new Map<string, string>();
  const belowRealStudOwner = new Map<string, string>();
  for (const lb of allBricks) {
    if (lb.y === layerY - 1) {
      for (const s of getBrickStudCells(lb)) {
        const sk = `${s.x},${s.z}`;
        belowAllStudOwner.set(sk, lb.id);
        if (!lb.isAutoSupport) {
          belowRealStudOwner.set(sk, lb.id);
        }
      }
    }
  }

  const candidateIds = BASIC_AND_CORNER_CANDIDATES.filter((id) =>
    id === 'c2x2_L' ? useCornerBricks : true
  );

  // BFS distance from real non-support studs below on layerY
  const distFromReal = new Map<string, number>();
  const bfsQ: Array<{ x: number; z: number; d: number }> = [];
  for (const k of cellColor.keys()) {
    if (belowRealStudOwner.has(k)) {
      const [sx, sz] = k.split(',').map(Number);
      distFromReal.set(k, 0);
      bfsQ.push({ x: sx, z: sz, d: 0 });
    }
  }
  let qh = 0;
  while (qh < bfsQ.length) {
    const cur = bfsQ[qh++];
    for (const [nx, nz] of [
      [cur.x + 1, cur.z],
      [cur.x - 1, cur.z],
      [cur.x, cur.z + 1],
      [cur.x, cur.z - 1],
    ]) {
      const nk = `${nx},${nz}`;
      if (!cellColor.has(nk) || distFromReal.has(nk)) continue;
      distFromReal.set(nk, cur.d + 1);
      bfsQ.push({ x: nx, z: nz, d: cur.d + 1 });
    }
  }

  const merged: PlacedBrick[] = [];
  let seq = 1;

  const tryPlaceAt = (tx: number, tz: number, checkCutoff: boolean) => {
    const targetCol = cellColor.get(`${tx},${tz}`);
    if (!targetCol || covered.has(`${tx},${tz}`)) return;

    let best: {
      partId: string;
      rotation: Rotation90;
      bx: number;
      bz: number;
      score: number;
    } | null = null;

    for (const partId of candidateIds) {
      for (const rot of getValidRotations(partId)) {
        const spec = getRotatedPartSpec(partId, rot);
        for (const anchor of spec.cells) {
          const bx = tx - anchor.dx;
          const bz = tz - anchor.dz;

          let valid = true;
          let supportedAll = 0;
          let supportedReal = 0;
          let overhangCount = 0;
          const realSet = new Set<string>();
          const realCoords: Array<{ x: number; z: number }> = [];
          const candCells = new Set<string>();
          let avgX = 0;
          let avgZ = 0;

          for (const c of spec.cells) {
            const cx = bx + c.dx;
            const cz = bz + c.dz;
            const ck = `${cx},${cz}`;
            if (covered.has(ck) || cellColor.get(ck) !== targetCol) {
              valid = false;
              break;
            }
            candCells.add(ck);
            avgX += cx;
            avgZ += cz;
            if (belowAllStudOwner.has(ck)) supportedAll++;
            const ro = belowRealStudOwner.get(ck);
            if (ro) {
              supportedReal++;
              realSet.add(ro);
              realCoords.push({ x: cx, z: cz });
            } else {
              overhangCount++;
            }
          }
          if (!valid || supportedAll === 0) continue;

          const studSet = new Set(spec.studCells.map((s) => `${bx + s.dx},${bz + s.dz}`));
          for (const c of spec.cells) {
            const ck = `${bx + c.dx},${bz + c.dz}`;
            if (requiredStuds.has(ck) && !studSet.has(ck)) {
              valid = false;
              break;
            }
          }
          if (!valid) continue;

          const cellCount = spec.cells.length;
          avgX /= cellCount;
          avgZ /= cellCount;

          let realSelfStable = false;
          if (supportedReal > 0) {
            let sMinX = Infinity, sMaxX = -Infinity, sMinZ = Infinity, sMaxZ = -Infinity;
            for (const rc of realCoords) {
              if (rc.x < sMinX) sMinX = rc.x;
              if (rc.x > sMaxX) sMaxX = rc.x;
              if (rc.z < sMinZ) sMinZ = rc.z;
              if (rc.z > sMaxZ) sMaxZ = rc.z;
            }
            const ohX = Math.max(0, sMinX - avgX, avgX - sMaxX);
            const ohZ = Math.max(0, sMinZ - avgZ, avgZ - sMaxZ);
            realSelfStable =
              !(supportedReal / cellCount < 0.49 && cellCount >= 3) &&
              ohX <= 1.05 &&
              ohZ <= 1.05;
          }

          let score =
            cellCount * 12 +
            Math.max(0, realSet.size - 1) * 32 +
            (partId === 'b1x1' ? -35 : 0);

          if (overhangCount > 0) {
            if (realSelfStable) score += 52 + overhangCount * 28;
            else if (supportedReal > 0) score += 16 + overhangCount * 8;
            else score -= 55;
          }

          if (checkCutoff) {
            const seenCutoff = new Set<string>();
            for (const c of spec.cells) {
              const cx = bx + c.dx;
              const cz = bz + c.dz;
              for (const [nx, nz] of [
                [cx + 1, cz],
                [cx - 1, cz],
                [cx, cz + 1],
                [cx, cz - 1],
              ]) {
                const nk = `${nx},${nz}`;
                if (
                  covered.has(nk) ||
                  candCells.has(nk) ||
                  !cellColor.has(nk) ||
                  seenCutoff.has(nk)
                ) {
                  continue;
                }
                const nd = distFromReal.get(nk);
                if (nd !== undefined && nd > 0) {
                  let hasShorterPath = false;
                  for (const [nnx, nnz] of [
                    [nx + 1, nz],
                    [nx - 1, nz],
                    [nx, nz + 1],
                    [nx, nz - 1],
                  ]) {
                    const nnk = `${nnx},${nnz}`;
                    if (covered.has(nnk) || candCells.has(nnk) || !cellColor.has(nnk)) continue;
                    const nnd = distFromReal.get(nnk);
                    if (nnd !== undefined && nnd < nd) {
                      hasShorterPath = true;
                      break;
                    }
                  }
                  if (!hasShorterPath) {
                    seenCutoff.add(nk);
                    score -= 120;
                  }
                }
              }
            }
          }

          if (!best || score > best.score) {
            best = { partId, rotation: rot, bx, bz, score };
          }
        }
      }
    }

    if (best) {
      const spec = getRotatedPartSpec(best.partId, best.rotation);
      for (const c of spec.cells) {
        covered.add(`${best.bx + c.dx},${best.bz + c.dz}`);
      }
      merged.push({
        id: `nb_rebridge_${layerY}_${seq++}`,
        partId: best.partId,
        x: best.bx,
        y: layerY,
        z: best.bz,
        rotation: best.rotation,
        colorId: targetCol,
      });
    }
  };

  // Pass 1: Farthest reachable overhang cells FIRST (corners with fewer neighbors first)
  const overhangCells: Array<{ x: number; z: number; d: number; deg: number }> = [];
  for (let z = minZ; z <= maxZ; z++) {
    for (let x = minX; x <= maxX; x++) {
      const k = `${x},${z}`;
      if (!cellColor.has(k) || covered.has(k) || belowRealStudOwner.has(k)) continue;
      let deg = 0;
      for (const [nx, nz] of [
        [x + 1, z],
        [x - 1, z],
        [x, z + 1],
        [x, z - 1],
      ]) {
        if (cellColor.has(`${nx},${nz}`)) deg++;
      }
      overhangCells.push({
        x,
        z,
        d: distFromReal.get(k) ?? 999,
        deg,
      });
    }
  }
  overhangCells.sort((a, b) => {
    const ad = a.d < 999 ? a.d : -1;
    const bd = b.d < 999 ? b.d : -1;
    if (bd !== ad) return bd - ad;
    return a.deg - b.deg;
  });
  for (const oc of overhangCells) {
    tryPlaceAt(oc.x, oc.z, true);
  }

  // Pass 2: Tile remaining cells on layerY
  for (let z = minZ; z <= maxZ; z++) {
    for (let x = minX; x <= maxX; x++) {
      tryPlaceAt(x, z, false);
    }
  }

  return [...otherBricks, ...keepBricks, ...merged];
}

/**
 * Attempts to prune redundant auto-support bricks, re-bridge layers over real model studs
 * so clear supports underneath can be removed, and replace tall 1x1 support pillars with
 * compact upper 1x2 brackets — strictly preserving buildability.
 */
function pruneRedundantSupportBricks(
  bricks: PlacedBrick[],
  baseplate: BaseplateOption,
  initialReport: BuildabilityReport,
  useCornerBricks: boolean,
  gridBounds: { sizeX: number; sizeZ: number }
): { bricks: PlacedBrick[]; report: BuildabilityReport } {
  if (!bricks.some((b) => b.isAutoSupport)) {
    return { bricks, report: initialReport };
  }

  const startTime = Date.now();
  const timeBudgetMs = 250;
  let curBricks = [...bricks];
  let curReport = initialReport;

  const pruneClustersAndSingles = (
    inputBricks: PlacedBrick[],
    inputReport: BuildabilityReport,
    deadlineMs: number
  ): { bricks: PlacedBrick[]; report: BuildabilityReport } => {
    let working = [...inputBricks];
    let workingReport = inputReport;

    // Step A: Connected support cluster pruning
    const supportBricks = working.filter((b) => b.isAutoSupport);
    if (supportBricks.length > 0 && Date.now() < deadlineMs) {
      const supCellOwner = new Map<string, string>();
      for (const sb of supportBricks) {
        for (const c of getBrickOccupiedCells(sb)) {
          supCellOwner.set(cellKey(c.x, c.y, c.z), sb.id);
        }
      }
      const adj = new Map<string, Set<string>>();
      for (const sb of supportBricks) adj.set(sb.id, new Set());
      for (const sb of supportBricks) {
        for (const c of getBrickOccupiedCells(sb)) {
          for (const [nx, ny, nz] of [
            [c.x + 1, c.y, c.z],
            [c.x - 1, c.y, c.z],
            [c.x, c.y + 1, c.z],
            [c.x, c.y - 1, c.z],
            [c.x, c.y, c.z + 1],
            [c.x, c.y, c.z - 1],
          ]) {
            const nid = supCellOwner.get(cellKey(nx, ny, nz));
            if (nid && nid !== sb.id) {
              adj.get(sb.id)!.add(nid);
              adj.get(nid)!.add(sb.id);
            }
          }
        }
      }
      const visited = new Set<string>();
      const clusters: Set<string>[] = [];
      for (const sb of supportBricks) {
        if (visited.has(sb.id)) continue;
        const cluster = new Set<string>();
        const q = [sb.id];
        visited.add(sb.id);
        let qh = 0;
        while (qh < q.length) {
          const cur = q[qh++];
          cluster.add(cur);
          for (const nxt of adj.get(cur)!) {
            if (!visited.has(nxt)) {
              visited.add(nxt);
              q.push(nxt);
            }
          }
        }
        clusters.push(cluster);
      }
      clusters.sort((a, b) => b.size - a.size);
      for (const cluster of clusters) {
        if (Date.now() >= deadlineMs) break;
        const tentative = working.filter((b) => !cluster.has(b.id));
        const nextRep = validateBuildability(tentative, baseplate);
        if (isSafeSupportReduction(nextRep, workingReport)) {
          working = tentative;
          workingReport = nextRep;
        }
      }
    }

    // Step B: Top-down individual support brick pruning
    for (let pass = 0; pass < 3; pass++) {
      if (Date.now() >= deadlineMs) break;
      let removedInPass = 0;
      const candidates = working
        .filter((b) => b.isAutoSupport)
        .sort((a, b) => b.y - a.y);
      if (candidates.length === 0) break;

      for (const cand of candidates) {
        if (Date.now() >= deadlineMs) break;
        if (!working.some((b) => b.id === cand.id)) continue;

        const candStudSet = new Set(
          getBrickStudCells(cand).map((s) => cellKey(s.x, s.y, s.z))
        );
        const remainingStudsOnLayer = new Set<string>();
        const upperTouching: PlacedBrick[] = [];
        for (const b of working) {
          if (b.id === cand.id) continue;
          if (b.y === cand.y) {
            for (const s of getBrickStudCells(b)) {
              remainingStudsOnLayer.add(cellKey(s.x, s.y, s.z));
            }
          } else if (b.y === cand.y + 1) {
            if (getBrickOccupiedCells(b).some((c) => candStudSet.has(cellKey(c.x, c.y - 1, c.z)))) {
              upperTouching.push(b);
            }
          }
        }

        let upperLoser = false;
        for (const ub of upperTouching) {
          if (
            !getBrickOccupiedCells(ub).some((c) =>
              remainingStudsOnLayer.has(cellKey(c.x, c.y - 1, c.z))
            )
          ) {
            upperLoser = true;
            break;
          }
        }
        if (upperLoser) continue;

        const tentative = working.filter((b) => b.id !== cand.id);
        const nextRep = validateBuildability(tentative, baseplate);
        if (isSafeSupportReduction(nextRep, workingReport)) {
          working = tentative;
          workingReport = nextRep;
          removedInPass++;
        }
      }
      if (removedInPass === 0) break;
    }

    return { bricks: working, report: workingReport };
  };

  const deadline = startTime + timeBudgetMs;
  const firstPrune = pruneClustersAndSingles(curBricks, curReport, deadline);
  curBricks = firstPrune.bricks;
  curReport = firstPrune.report;

  // Step C: Local model-layer re-bridging + re-prune
  if (curBricks.some((b) => b.isAutoSupport) && Date.now() < deadline) {
    const supStudPositions = new Set<string>();
    for (const b of curBricks) {
      if (!b.isAutoSupport) continue;
      for (const s of getBrickStudCells(b)) {
        supStudPositions.add(cellKey(s.x, s.y, s.z));
      }
    }
    const targetLayers = new Set<number>();
    for (const b of curBricks) {
      if (b.isAutoSupport || b.y <= 0) continue;
      for (const c of getBrickOccupiedCells(b)) {
        if (supStudPositions.has(cellKey(c.x, c.y - 1, c.z))) {
          targetLayers.add(b.y);
          break;
        }
      }
    }

    for (const ly of Array.from(targetLayers).sort((a, b) => a - b)) {
      if (Date.now() >= deadline) break;
      const rebridged = rebridgeLayerIgnoringSupports(curBricks, ly, useCornerBricks);
      const rebridgedRep = validateBuildability(rebridged, baseplate);
      if (!rebridgedRep.isBuildable) continue;

      const repruned = pruneClustersAndSingles(rebridged, rebridgedRep, deadline);
      const prevSupCount = curBricks.filter((b) => b.isAutoSupport).length;
      const nextSupCount = repruned.bricks.filter((b) => b.isAutoSupport).length;
      if (nextSupCount < prevSupCount && isSafeSupportReduction(repruned.report, curReport)) {
        curBricks = repruned.bricks;
        curReport = repruned.report;
      }
    }
  }

  // Step D: Replace tall 1x1 clear columns (>= 3 tall) with a single upper 1x2 bracket
  if (curBricks.some((b) => b.isAutoSupport) && Date.now() < deadline) {
    const colMap = new Map<string, PlacedBrick[]>();
    for (const b of curBricks) {
      if (b.isAutoSupport && b.partId === 'b1x1') {
        const k = `${b.x},${b.z}`;
        const list = colMap.get(k) ?? [];
        list.push(b);
        colMap.set(k, list);
      }
    }

    let bracketSeq = 1;
    for (const [, list] of colMap) {
      if (Date.now() >= deadline) break;
      if (list.length < 3) continue;
      list.sort((a, b) => a.y - b.y);
      // Verify contiguous stack
      let contiguous = true;
      for (let i = 1; i < list.length; i++) {
        if (list[i].y !== list[i - 1].y + 1) {
          contiguous = false;
          break;
        }
      }
      if (!contiguous) continue;
      const topBrick = list[list.length - 1];
      const topY = topBrick.y;
      if (topY < 1) continue;

      const occupiedMap = new Set<string>();
      const realStudMap = new Set<string>();
      for (const b of curBricks) {
        for (const c of getBrickOccupiedCells(b)) {
          occupiedMap.add(cellKey(c.x, c.y, c.z));
        }
        if (!b.isAutoSupport) {
          for (const s of getBrickStudCells(b)) {
            realStudMap.add(cellKey(s.x, s.y, s.z));
          }
        }
      }

      const removeIds = new Set(list.map((b) => b.id));
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nx = topBrick.x + dx;
        const nz = topBrick.z + dz;
        if (nx < 0 || nx >= gridBounds.sizeX || nz < 0 || nz >= gridBounds.sizeZ) continue;
        if (occupiedMap.has(cellKey(nx, topY, nz))) continue;
        if (!realStudMap.has(cellKey(nx, topY - 1, nz))) continue;

        const bracket: PlacedBrick = {
          id: `nb_sup_br_${topY}_${bracketSeq++}`,
          partId: 'b1x2',
          x: Math.min(topBrick.x, nx),
          y: topY,
          z: Math.min(topBrick.z, nz),
          rotation: dx !== 0 ? 0 : 1,
          colorId: topBrick.colorId,
          isAutoSupport: true,
        };
        const tentative = [...curBricks.filter((b) => !removeIds.has(b.id)), bracket];
        const nextRep = validateBuildability(tentative, baseplate);
        if (isSafeSupportReduction(nextRep, curReport)) {
          curBricks = tentative;
          curReport = nextRep;
          break;
        }
      }
    }
  }

  return { bricks: curBricks, report: curReport };
}

/**
 * Attempts to omit hidden interior bricks whenever removing them leaves the model
 * 100% physically buildable without introducing floating parts, new cantilevers,
 * weak 1-stud joints, or disconnected components.
 */
function pruneRedundantInteriorBricks(
  bricks: PlacedBrick[],
  grid: VoxelGrid,
  baseplate: BaseplateOption,
  initialReport: BuildabilityReport
): { bricks: PlacedBrick[]; report: BuildabilityReport; omittedCount: number } {
  const { sizeX, sizeY, sizeZ, origInteriorMask } = grid;
  const idxOf = (x: number, y: number, z: number) => (y * sizeZ + z) * sizeX + x;

  const isStrictlyInteriorBrick = (b: PlacedBrick): boolean => {
    if (b.isAutoSupport) return false;
    const cells = getBrickOccupiedCells(b);
    for (const c of cells) {
      if (c.x < 0 || c.x >= sizeX || c.y < 0 || c.y >= sizeY || c.z < 0 || c.z >= sizeZ) {
        return false;
      }
      if (origInteriorMask[idxOf(c.x, c.y, c.z)] !== 1) {
        return false;
      }
    }
    return true;
  };

  let curBricks = [...bricks];
  let curReport = initialReport;
  const baselineScore = initialReport.score;
  let omittedCount = 0;
  const startTime = Date.now();
  const timeBudgetMs = 180;

  for (let pass = 0; pass < 2; pass++) {
    let removedInPass = 0;

    // Sort candidates: upper layers first, then larger bricks first
    const candidates = curBricks
      .filter(isStrictlyInteriorBrick)
      .sort((a, b) => {
        if (b.y !== a.y) return b.y - a.y;
        return getBrickOccupiedCells(b).length - getBrickOccupiedCells(a).length;
      });

    if (candidates.length === 0) break;

    for (const cand of candidates) {
      if (Date.now() - startTime > timeBudgetMs) break;

      // Fast local check: verify bricks immediately above cand still retain >= 1 stud support
      const candStudSet = new Set(
        getBrickStudCells(cand).map((s) => cellKey(s.x, s.y, s.z))
      );

      // Build stud set of remaining bricks on layer cand.y
      const remainingStudsOnLayer = new Set<string>();
      const upperTouching: PlacedBrick[] = [];
      for (const b of curBricks) {
        if (b.id === cand.id) continue;
        if (b.y === cand.y) {
          for (const s of getBrickStudCells(b)) {
            remainingStudsOnLayer.add(cellKey(s.x, s.y, s.z));
          }
        } else if (b.y === cand.y + 1) {
          const cells = getBrickOccupiedCells(b);
          if (cells.some((c) => candStudSet.has(cellKey(c.x, c.y - 1, c.z)))) {
            upperTouching.push(b);
          }
        }
      }

      let upperLoser = false;
      for (const ub of upperTouching) {
        const stillSupported = getBrickOccupiedCells(ub).some((c) =>
          remainingStudsOnLayer.has(cellKey(c.x, c.y - 1, c.z))
        );
        if (!stillSupported) {
          upperLoser = true;
          break;
        }
      }
      if (upperLoser) continue;

      const tentative = curBricks.filter((b) => b.id !== cand.id);
      const nextReport = validateBuildability(tentative, baseplate);

      const safe =
        nextReport.isBuildable &&
        nextReport.floatingBrickIds.length === 0 &&
        nextReport.unsupportedBrickIds.length === 0 &&
        nextReport.disconnectedComponentCount <= curReport.disconnectedComponentCount &&
        nextReport.unstableCantileverIds.length <= curReport.unstableCantileverIds.length &&
        nextReport.weakJointBrickIds.length <= curReport.weakJointBrickIds.length &&
        nextReport.score >= baselineScore - 1;

      if (safe) {
        curBricks = tentative;
        curReport = nextReport;
        omittedCount++;
        removedInPass++;
      }
    }

    if (removedInPass === 0 || Date.now() - startTime > timeBudgetMs) break;
  }

  return { bricks: curBricks, report: curReport, omittedCount };
}

/**
 * Core Phase 1 (layer-by-layer interlocking) + Phase 2 (connectivity repair).
 */
function solveCoreLayout(
  grid: VoxelGrid,
  options: SolverOptions
): { bricks: PlacedBrick[]; report: BuildabilityReport } {
  const { sizeX, sizeY, sizeZ, occupied, isInterior, isAutoSupport, colorIndex, paletteIds } = grid;
  const idxOf = (x: number, y: number, z: number) => (y * sizeZ + z) * sizeX + x;

  const candidatePartIds = BASIC_AND_CORNER_CANDIDATES.filter((id) => {
    if (id === 'c2x2_L') return options.useCornerBricks;
    return true;
  });

  const bricks: PlacedBrick[] = [];
  let nextBrickSeq = 1;
  const makeId = () => `nb_${nextBrickSeq++}`;

  const minimizeSupports = options.minimizeSupports !== false;

  // Track brick ownership & upward stud ownership for layer-by-layer interlocking
  const placedOwner = new Map<string, string>(); // "x,y,z" -> brickId
  const placedStudOwner = new Map<string, string>(); // "x,y,z" -> brickId
  const placedRealStudOwner = new Map<string, string>(); // "x,y,z" -> non-support brickId

  const placeBrick = (
    partId: string,
    x: number,
    y: number,
    z: number,
    rotation: Rotation90,
    colorId: string,
    autoSupport: boolean
  ): PlacedBrick => {
    const id = makeId();
    const brick: PlacedBrick = {
      id,
      partId,
      x,
      y,
      z,
      rotation,
      colorId,
      isAutoSupport: autoSupport || undefined,
    };
    bricks.push(brick);
    for (const c of getBrickOccupiedCells(brick)) {
      placedOwner.set(cellKey(c.x, c.y, c.z), id);
    }
    for (const s of getBrickStudCells(brick)) {
      const sk = cellKey(s.x, s.y, s.z);
      placedStudOwner.set(sk, id);
      if (!autoSupport) {
        placedRealStudOwner.set(sk, id);
      }
    }
    return brick;
  };

  const estimateOnDemandSupportCost = (sx: number, targetY: number, sz: number): number => {
    let verticalDrop = 0;
    for (let py = targetY - 1; py >= 0; py--) {
      if (placedOwner.has(cellKey(sx, py, sz))) break;
      verticalDrop++;
    }
    if (!minimizeSupports || targetY < 2 || verticalDrop < 3) {
      return verticalDrop;
    }
    const py = targetY - 1;
    const dirs: Array<[number, number]> = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [dx, dz] of dirs) {
      const nx = sx + dx;
      const nz = sz + dz;
      if (nx < 0 || nx >= sizeX || nz < 0 || nz >= sizeZ) continue;
      if (!placedOwner.has(cellKey(sx, py, sz)) && !placedOwner.has(cellKey(nx, py, nz))) {
        if (placedStudOwner.has(cellKey(nx, py - 1, nz))) return 1;
      }
    }
    if (verticalDrop >= 5) {
      for (const [dx, dz] of dirs) {
        const ex = sx + dx * 3;
        const ez = sz + dz * 3;
        if (ex < 0 || ex >= sizeX || ez < 0 || ez >= sizeZ) continue;
        let ok = true;
        for (let k = 0; k < 4; k++) {
          if (placedOwner.has(cellKey(sx + dx * k, py, sz + dz * k))) {
            ok = false;
            break;
          }
        }
        if (
          ok &&
          placedStudOwner.has(cellKey(sx + dx * 2, py - 1, sz + dz * 2)) &&
          placedStudOwner.has(cellKey(sx + dx * 3, py - 1, sz + dz * 3))
        ) {
          return 1;
        }
      }
    }
    return verticalDrop;
  };

  const insertMinimalOnDemandSupport = (
    sx: number,
    targetY: number,
    sz: number,
    fallbackColorId: string
  ): boolean => {
    if (targetY <= 0) return false;
    const supportColId = options.supportMode === 'clear_pillars' ? 'clear' : fallbackColorId;

    let verticalDrop = 0;
    for (let py = targetY - 1; py >= 0; py--) {
      if (placedOwner.has(cellKey(sx, py, sz))) break;
      verticalDrop++;
    }
    if (verticalDrop === 0) return false;

    if (minimizeSupports && targetY >= 2 && verticalDrop >= 3) {
      const py = targetY - 1;
      const dirs: Array<[number, number]> = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];

      // 1x2 bracket anchored on real (preferred) or existing stud 1 stud away
      let best2: { dx: number; dz: number; onReal: boolean } | null = null;
      for (const [dx, dz] of dirs) {
        const nx = sx + dx;
        const nz = sz + dz;
        if (nx < 0 || nx >= sizeX || nz < 0 || nz >= sizeZ) continue;
        if (placedOwner.has(cellKey(sx, py, sz)) || placedOwner.has(cellKey(nx, py, nz))) continue;
        const anchorKey = cellKey(nx, py - 1, nz);
        if (!placedStudOwner.has(anchorKey)) continue;
        const onReal = placedRealStudOwner.has(anchorKey);
        if (!best2 || (onReal && !best2.onReal)) {
          best2 = { dx, dz, onReal };
          if (onReal) break;
        }
      }
      if (best2) {
        const nx = sx + best2.dx;
        const nz = sz + best2.dz;
        placeBrick(
          'b1x2',
          Math.min(sx, nx),
          py,
          Math.min(sz, nz),
          best2.dx !== 0 ? 0 : 1,
          supportColId,
          true
        );
        return true;
      }

      // 1x4 bracket if drop >= 5
      if (verticalDrop >= 5) {
        let best4: { dx: number; dz: number; onReal: boolean } | null = null;
        for (const [dx, dz] of dirs) {
          const ex = sx + dx * 3;
          const ez = sz + dz * 3;
          if (ex < 0 || ex >= sizeX || ez < 0 || ez >= sizeZ) continue;
          let ok = true;
          for (let k = 0; k < 4; k++) {
            if (placedOwner.has(cellKey(sx + dx * k, py, sz + dz * k))) {
              ok = false;
              break;
            }
          }
          if (!ok) continue;
          const a2 = cellKey(sx + dx * 2, py - 1, sz + dz * 2);
          const a3 = cellKey(sx + dx * 3, py - 1, sz + dz * 3);
          if (!placedStudOwner.has(a2) || !placedStudOwner.has(a3)) continue;
          const onReal = placedRealStudOwner.has(a2) || placedRealStudOwner.has(a3);
          if (!best4 || (onReal && !best4.onReal)) {
            best4 = { dx, dz, onReal };
            if (onReal) break;
          }
        }
        if (best4) {
          const ex = sx + best4.dx * 3;
          const ez = sz + best4.dz * 3;
          placeBrick(
            'b1x4',
            Math.min(sx, ex),
            py,
            Math.min(sz, ez),
            best4.dx !== 0 ? 0 : 1,
            supportColId,
            true
          );
          return true;
        }
      }
    }

    // Fallback: vertical 1x1 support stack down until hitting existing brick or ground
    let placedAny = false;
    for (let py = targetY - 1; py >= 0; py--) {
      const k = cellKey(sx, py, sz);
      if (placedOwner.has(k)) break;
      placeBrick('b1x1', sx, py, sz, 0, supportColId, true);
      placedAny = true;
    }
    return placedAny;
  };

  // Phase 1: Layer-by-layer interlocking tiling (y = 0 .. sizeY - 1)
  for (let y = 0; y < sizeY; y++) {
    const covered = new Uint8Array(sizeX * sizeZ);
    const layerIdx = (x: number, z: number) => z * sizeX + x;
    const hasSupportOnBelowLayer =
      y > 0 && bricks.some((b) => b.isAutoSupport && b.y === y - 1);

    const distFromReal = y > 0 ? new Int16Array(sizeX * sizeZ).fill(999) : null;
    if (y > 0 && distFromReal) {
      const bq: Array<{ x: number; z: number }> = [];
      for (let z = 0; z < sizeZ; z++) {
        for (let x = 0; x < sizeX; x++) {
          const vid = idxOf(x, y, z);
          if (!occupied[vid] || isAutoSupport[vid] === 1) continue;
          const hasSeed = minimizeSupports
            ? placedRealStudOwner.has(cellKey(x, y - 1, z))
            : placedStudOwner.has(cellKey(x, y - 1, z));
          if (hasSeed) {
            distFromReal[layerIdx(x, z)] = 0;
            bq.push({ x, z });
          }
        }
      }
      let bh = 0;
      while (bh < bq.length) {
        const cur = bq[bh++];
        const cd = distFromReal[layerIdx(cur.x, cur.z)];
        for (const [nx, nz] of [
          [cur.x + 1, cur.z],
          [cur.x - 1, cur.z],
          [cur.x, cur.z + 1],
          [cur.x, cur.z - 1],
        ]) {
          if (nx < 0 || nx >= sizeX || nz < 0 || nz >= sizeZ) continue;
          const nvid = idxOf(nx, y, nz);
          if (!occupied[nvid] || isAutoSupport[nvid] === 1) continue;
          const nli = layerIdx(nx, nz);
          if (distFromReal[nli] > cd + 1) {
            distFromReal[nli] = cd + 1;
            bq.push({ x: nx, z: nz });
          }
        }
      }
    }

    // Helper to test whether placing candidate (partId, rot) at (bx, y, bz) is valid & score it
    const evaluateCandidate = (
      partId: string,
      rotation: Rotation90,
      bx: number,
      bz: number,
      targetColorId: string | null,
      requireAutoSupportMatch: boolean,
      preferBridge = false
    ): { score: number; colorId: string } | null => {
      const spec = getRotatedPartSpec(partId, rotation);
      if (bx < 0 || bz < 0 || bx + spec.width > sizeX || bz + spec.depth > sizeZ) {
        return null;
      }

      let surfaceColor: string | null = targetColorId;
      let anySurface = false;
      let supportedStuds = 0;
      let realSupportedStuds = 0;
      let overhangCellsCovered = 0;
      const belowBrickSet = new Set<string>();
      const realBelowBrickSet = new Set<string>();
      const realSupportedCoords: Array<{ x: number; z: number }> = [];
      let avgX = 0;
      let avgZ = 0;

      for (const c of spec.cells) {
        const cx = bx + c.dx;
        const cz = bz + c.dz;
        if (covered[layerIdx(cx, cz)]) return null;
        const vid = idxOf(cx, y, cz);
        if (!occupied[vid]) return null;
        if ((isAutoSupport[vid] === 1) !== requireAutoSupportMatch) return null;

        const cId = paletteIds[colorIndex[vid]] ?? 'white';
        if (isInterior[vid] === 0) {
          anySurface = true;
          if (surfaceColor === null) {
            surfaceColor = cId;
          } else if (surfaceColor !== cId) {
            return null;
          }
        } else if (!options.internalColorBridging) {
          if (surfaceColor === null) {
            surfaceColor = cId;
          } else if (surfaceColor !== cId) {
            return null;
          }
        }

        avgX += cx;
        avgZ += cz;

        if (y > 0) {
          const sk = cellKey(cx, y - 1, cz);
          const belowOwner = placedStudOwner.get(sk);
          if (belowOwner) {
            supportedStuds++;
            belowBrickSet.add(belowOwner);
          }
          const realOwner = placedRealStudOwner.get(sk);
          if (realOwner) {
            realSupportedStuds++;
            realBelowBrickSet.add(realOwner);
            realSupportedCoords.push({ x: cx, z: cz });
          } else {
            overhangCellsCovered++;
          }
        }
      }

      // Above y = 0, every brick MUST have at least 1 supporting stud directly underneath
      if (y > 0 && supportedStuds === 0) {
        return null;
      }

      if (surfaceColor === null) {
        // Purely interior brick when internalColorBridging is true
        const firstVid = idxOf(bx + spec.cells[0].dx, y, bz + spec.cells[0].dz);
        surfaceColor = paletteIds[colorIndex[firstVid]] ?? 'light_gray';
      }

      // If no surface cells exist and targetColorId wasn't forced, check uniform color preference
      let interiorMismatchPenalty = 0;
      if (anySurface && options.internalColorBridging) {
        for (const c of spec.cells) {
          const vid = idxOf(bx + c.dx, y, bz + c.dz);
          if (isInterior[vid] === 1 && paletteIds[colorIndex[vid]] !== surfaceColor) {
            interiorMismatchPenalty += 1.5;
          }
        }
      }

      const cellCount = spec.cells.length;
      const supportRatio = y > 0 ? supportedStuds / cellCount : 1;

      // Cross-seam interlocking bonus
      let score = cellCount * 12 + spec.part.solverPriority * 0.25;
      score += Math.max(0, belowBrickSet.size - 1) * 34;

      if (y > 0 && !requireAutoSupportMatch && minimizeSupports) {
        avgX /= cellCount;
        avgZ /= cellCount;
        let realSelfStable = false;
        if (realSupportedStuds > 0) {
          let sMinX = Infinity, sMaxX = -Infinity, sMinZ = Infinity, sMaxZ = -Infinity;
          for (const rc of realSupportedCoords) {
            if (rc.x < sMinX) sMinX = rc.x;
            if (rc.x > sMaxX) sMaxX = rc.x;
            if (rc.z < sMinZ) sMinZ = rc.z;
            if (rc.z > sMaxZ) sMaxZ = rc.z;
          }
          const overhangDistX = Math.max(0, sMinX - avgX, avgX - sMaxX);
          const overhangDistZ = Math.max(0, sMinZ - avgZ, avgZ - sMaxZ);
          realSelfStable =
            !(realSupportedStuds / cellCount < 0.49 && cellCount >= 3) &&
            overhangDistX <= 1.05 &&
            overhangDistZ <= 1.05;
        }
        if (overhangCellsCovered > 0) {
          if (realSupportedStuds === 0) {
            score -= 55;
          } else if (preferBridge || hasSupportOnBelowLayer) {
            if (realSelfStable) {
              score += (hasSupportOnBelowLayer ? 48 : 22) + overhangCellsCovered * (hasSupportOnBelowLayer ? 22 : 8);
            } else {
              score += (hasSupportOnBelowLayer ? 14 : 6) + overhangCellsCovered * 4;
            }
          }
        }
        if (hasSupportOnBelowLayer) {
          score += Math.max(0, realBelowBrickSet.size - 1) * 8;
        }
        if (preferBridge && distFromReal) {
          const seenCutoff = new Set<number>();
          for (const c of spec.cells) {
            const cx = bx + c.dx;
            const cz = bz + c.dz;
            for (const [nx, nz] of [
              [cx + 1, cz],
              [cx - 1, cz],
              [cx, cz + 1],
              [cx, cz - 1],
            ]) {
              if (nx < 0 || nx >= sizeX || nz < 0 || nz >= sizeZ) continue;
              const nli = layerIdx(nx, nz);
              if (covered[nli] || seenCutoff.has(nli)) continue;
              const coveredByCand = spec.cells.some(
                (sc) => bx + sc.dx === nx && bz + sc.dz === nz
              );
              if (coveredByCand) continue;
              const nvid = idxOf(nx, y, nz);
              if (!occupied[nvid] || isAutoSupport[nvid] === 1) continue;
              const nd = distFromReal[nli];
              if (nd > 0 && nd < 999) {
                let hasShorterPath = false;
                for (const [nnx, nnz] of [
                  [nx + 1, nz],
                  [nx - 1, nz],
                  [nx, nz + 1],
                  [nx, nz - 1],
                ]) {
                  if (nnx < 0 || nnx >= sizeX || nnz < 0 || nnz >= sizeZ) continue;
                  const nnli = layerIdx(nnx, nnz);
                  if (covered[nnli]) continue;
                  const nnByCand = spec.cells.some(
                    (sc) => bx + sc.dx === nnx && bz + sc.dz === nnz
                  );
                  if (nnByCand) continue;
                  const nnvid = idxOf(nnx, y, nnz);
                  if (!occupied[nnvid] || isAutoSupport[nnvid] === 1) continue;
                  if (distFromReal[nnli] < nd) {
                    hasShorterPath = true;
                    break;
                  }
                }
                if (!hasShorterPath) {
                  seenCutoff.add(nli);
                  score -= 120;
                }
              }
            }
          }
        }
      }

      // Alternating running-bond orientation parity per layer
      const preferX = y % 2 === 0;
      if (spec.width > spec.depth && preferX) score += 10;
      if (spec.depth > spec.width && !preferX) score += 10;

      // Stability bonus for well-supported bricks
      score += supportRatio * 18;
      if (y > 0 && supportRatio < 0.5 && cellCount >= 3) {
        score -= 18; // avoid risky long cantilevers when a well-supported brick fits
      }

      // Strongly discourage 1x1 when larger interlocking bricks fit
      if (partId === 'b1x1') score -= 35;

      // Penalize creating isolated 1-cell air/uncovered pockets immediately beside the brick
      let orphanPenalty = 0;
      for (const c of spec.cells) {
        const cx = bx + c.dx;
        const cz = bz + c.dz;
        const dirs = [
          [cx + 1, cz],
          [cx - 1, cz],
          [cx, cz + 1],
          [cx, cz - 1],
        ];
        for (const [nx, nz] of dirs) {
          if (nx < 0 || nx >= sizeX || nz < 0 || nz >= sizeZ) continue;
          if (covered[layerIdx(nx, nz)]) continue;
          const nvid = idxOf(nx, y, nz);
          if (!occupied[nvid] || (isAutoSupport[nvid] === 1) !== requireAutoSupportMatch) continue;
          // Check if (nx, nz) would end up trapped with 0 uncovered same-type neighbors
          let openN = 0;
          for (const [nnx, nnz] of [
            [nx + 1, nz],
            [nx - 1, nz],
            [nx, nz + 1],
            [nx, nz - 1],
          ]) {
            if (nnx < 0 || nnx >= sizeX || nnz < 0 || nnz >= sizeZ) continue;
            // skip cells that the candidate itself will cover
            const coveredByCand = spec.cells.some(
              (sc) => bx + sc.dx === nnx && bz + sc.dz === nnz
            );
            if (coveredByCand || covered[layerIdx(nnx, nnz)]) continue;
            if (occupied[idxOf(nnx, y, nnz)]) openN++;
          }
          if (openN === 0) orphanPenalty += 4;
        }
      }

      score -= orphanPenalty + interiorMismatchPenalty;
      return { score, colorId: surfaceColor };
    };

    const markCovered = (partId: string, rotation: Rotation90, bx: number, bz: number) => {
      const spec = getRotatedPartSpec(partId, rotation);
      for (const c of spec.cells) {
        covered[layerIdx(bx + c.dx, bz + c.dz)] = 1;
      }
    };

    // Helper: find best placement covering a specific required cell (tx, tz)
    const placeBestCoveringCell = (
      tx: number,
      tz: number,
      partIds: string[],
      requireAutoSupportMatch: boolean,
      preferBridge = false
    ) => {
      let best: {
        partId: string;
        rotation: Rotation90;
        bx: number;
        bz: number;
        colorId: string;
        score: number;
      } | null = null;

      for (const partId of partIds) {
        for (const rot of getValidRotations(partId)) {
          const spec = getRotatedPartSpec(partId, rot);
          for (const c of spec.cells) {
            const bx = tx - c.dx;
            const bz = tz - c.dz;
            const res = evaluateCandidate(
              partId,
              rot,
              bx,
              bz,
              null,
              requireAutoSupportMatch,
              preferBridge
            );
            if (!res) continue;
            if (!best || res.score > best.score) {
              best = {
                partId,
                rotation: rot,
                bx,
                bz,
                colorId: res.colorId,
                score: res.score,
              };
            }
          }
        }
      }

      if (best) {
        markCovered(best.partId, best.rotation, best.bx, best.bz);
        placeBrick(
          best.partId,
          best.bx,
          y,
          best.bz,
          best.rotation,
          best.colorId,
          requireAutoSupportMatch
        );
        return true;
      }
      return false;
    };

    // Pass 1A: Anchor overhanging cells at y > 0.
    // Only use farthest-first corner ordering + bridge bias when wide overhangs (>= 3) or support bricks below exist.
    if (y > 0 && distFromReal) {
      const overhangCells: Array<{ x: number; z: number; d: number; deg: number }> = [];
      let maxOverhangDist = 0;
      for (let z = 0; z < sizeZ; z++) {
        for (let x = 0; x < sizeX; x++) {
          const vid = idxOf(x, y, z);
          if (!occupied[vid] || isAutoSupport[vid] === 1) continue;
          const d = distFromReal[layerIdx(x, z)];
          if (d > 0) {
            if (d < 999 && d > maxOverhangDist) maxOverhangDist = d;
            let deg = 0;
            for (const [nx, nz] of [
              [x + 1, z],
              [x - 1, z],
              [x, z + 1],
              [x, z - 1],
            ]) {
              if (nx < 0 || nx >= sizeX || nz < 0 || nz >= sizeZ) continue;
              const nvid = idxOf(nx, y, nz);
              if (occupied[nvid] && isAutoSupport[nvid] === 0) deg++;
            }
            overhangCells.push({ x, z, d, deg });
          }
        }
      }
      const useLongBridgeOrder =
        minimizeSupports && (maxOverhangDist >= 3 || hasSupportOnBelowLayer);
      if (useLongBridgeOrder) {
        overhangCells.sort((a, b) => {
          const ad = a.d < 999 ? a.d : -1;
          const bd = b.d < 999 ? b.d : -1;
          if (bd !== ad) return bd - ad;
          return a.deg - b.deg;
        });
      }
      for (const cell of overhangCells) {
        if (covered[layerIdx(cell.x, cell.z)]) continue;
        placeBestCoveringCell(cell.x, cell.z, candidatePartIds, false, useLongBridgeOrder);
      }
    }

    // Pass 1B: Tile remaining model voxels in alternating sweep order
    const zOrder: number[] = [];
    for (let z = 0; z < sizeZ; z++) zOrder.push(y % 2 === 0 ? z : sizeZ - 1 - z);
    const xOrder: number[] = [];
    for (let x = 0; x < sizeX; x++) xOrder.push(y % 2 === 0 ? x : sizeX - 1 - x);

    for (const z of zOrder) {
      for (const x of xOrder) {
        if (covered[layerIdx(x, z)]) continue;
        const vid = idxOf(x, y, z);
        if (!occupied[vid] || isAutoSupport[vid] === 1) continue;
        placeBestCoveringCell(x, z, candidatePartIds, false);
      }
    }

    // Pass 1C: Tile auto-support voxels separately with clear/support bricks
    // First anchor cantilevered auto-support voxels (e.g. 1x2 / 1x4 clear brackets)
    if (y > 0) {
      for (let z = 0; z < sizeZ; z++) {
        for (let x = 0; x < sizeX; x++) {
          if (covered[layerIdx(x, z)]) continue;
          const vid = idxOf(x, y, z);
          if (!occupied[vid] || isAutoSupport[vid] !== 1) continue;
          if (!placedStudOwner.has(cellKey(x, y - 1, z))) {
            placeBestCoveringCell(x, z, SUPPORT_CANDIDATES, true);
          }
        }
      }
    }
    for (let z = 0; z < sizeZ; z++) {
      for (let x = 0; x < sizeX; x++) {
        if (covered[layerIdx(x, z)]) continue;
        const vid = idxOf(x, y, z);
        if (!occupied[vid] || isAutoSupport[vid] !== 1) continue;
        placeBestCoveringCell(x, z, SUPPORT_CANDIDATES, true);
      }
    }
  }

  // Phase 2: Connectivity & Stability Repair Loop
  let report = validateBuildability(bricks, options.baseplate);
  if (!report.isBuildable && options.strictBuildability) {
    // 2A: Attempt to bridge vertical floating or disconnected components by inserting
    // clear/matching support columns underneath floating/unsupported bricks down to ground or solid brick.
    const rebuildLookups = () => {
      placedOwner.clear();
      placedStudOwner.clear();
      placedRealStudOwner.clear();
      for (const b of bricks) {
        for (const c of getBrickOccupiedCells(b)) {
          placedOwner.set(cellKey(c.x, c.y, c.z), b.id);
        }
        for (const s of getBrickStudCells(b)) {
          const sk = cellKey(s.x, s.y, s.z);
          placedStudOwner.set(sk, b.id);
          if (!b.isAutoSupport) {
            placedRealStudOwner.set(sk, b.id);
          }
        }
      }
    };

    const repairIds = new Set([...report.unsupportedBrickIds, ...report.floatingBrickIds]);
    if (repairIds.size > 0 && options.supportMode !== 'none') {
      const supportColId = options.supportMode === 'clear_pillars' ? 'clear' : null;
      // Sort lowest-y floating bricks first
      const toSupport = bricks
        .filter((b) => repairIds.has(b.id) && b.y > 0)
        .sort((a, b) => a.y - b.y);

      for (const fb of toSupport) {
        // Re-check if already supported by a newly inserted pillar
        const cells = getBrickOccupiedCells(fb);
        const alreadySupported = cells.some((c) =>
          placedStudOwner.has(cellKey(c.x, c.y - 1, c.z))
        );
        if (alreadySupported && !report.floatingBrickIds.includes(fb.id)) continue;

        if (minimizeSupports) {
          let bestCell = cells[0];
          let bestCost = estimateOnDemandSupportCost(bestCell.x, fb.y, bestCell.z);
          for (let i = 1; i < cells.length; i++) {
            const c = cells[i];
            const cost = estimateOnDemandSupportCost(c.x, fb.y, c.z);
            if (cost < bestCost) {
              bestCost = cost;
              bestCell = c;
            }
          }
          insertMinimalOnDemandSupport(bestCell.x, fb.y, bestCell.z, supportColId ?? fb.colorId);
        } else {
          // Pick center-most cell of fb to drop support column straight down
          const anchorCell = cells[Math.floor(cells.length / 2)];
          const colToUse = supportColId ?? fb.colorId;
          for (let py = fb.y - 1; py >= 0; py--) {
            const k = cellKey(anchorCell.x, py, anchorCell.z);
            if (placedOwner.has(k)) break;
            placeBrick('b1x1', anchorCell.x, py, anchorCell.z, 0, colToUse, true);
          }
        }
      }
      rebuildLookups();
      report = validateBuildability(bricks, options.baseplate);
    }

    // 2B: Merge any remaining 1x1 support stacks vertically aligned horizontally if needed
    // And check if disconnected components remain solely because separate feet rest on y=0 with no baseplate
    if (!report.isBuildable && report.disconnectedComponentCount > 1 && options.baseplate === 'none') {
      const spanX = report.baseBounds.maxX - report.baseBounds.minX + 1;
      const spanZ = report.baseBounds.maxZ - report.baseBounds.minZ + 1;
      const rec: BaseplateOption = Math.max(spanX, spanZ) <= 10 ? '10x10' : '20x20';
      // Check if baseplate actually makes it buildable
      const withBp = validateBuildability(bricks, rec);
      if (withBp.isBuildable) {
        // Keep user's baseplate option untouched or advise in SolveResult
        // Wait: if strictBuildability is on and supportMode !== 'none', also check if a thin clear ground tie or baseplate recommendation is better.
        // Recommending baseplate while preserving user option cleanly informs UI, OR if user enables baseplate it's 100/100!
      }
    }
  }

  if (minimizeSupports && report.isBuildable && bricks.some((b) => b.isAutoSupport)) {
    const pruned = pruneRedundantSupportBricks(
      bricks,
      options.baseplate,
      report,
      options.useCornerBricks,
      { sizeX, sizeZ }
    );
    return { bricks: pruned.bricks, report: pruned.report };
  }

  return { bricks, report };
}

function buildSolidIsInterior(
  solidOccupied: Uint8Array,
  sizeX: number,
  sizeY: number,
  sizeZ: number
): Uint8Array {
  const out = new Uint8Array(solidOccupied.length);
  const idxOf = (x: number, y: number, z: number) => (y * sizeZ + z) * sizeX + x;
  for (let y = 1; y < sizeY - 1; y++) {
    for (let z = 1; z < sizeZ - 1; z++) {
      for (let x = 1; x < sizeX - 1; x++) {
        const id = idxOf(x, y, z);
        if (
          solidOccupied[id] &&
          solidOccupied[idxOf(x - 1, y, z)] &&
          solidOccupied[idxOf(x + 1, y, z)] &&
          solidOccupied[idxOf(x, y - 1, z)] &&
          solidOccupied[idxOf(x, y + 1, z)] &&
          solidOccupied[idxOf(x, y, z - 1)] &&
          solidOccupied[idxOf(x, y, z + 1)]
        ) {
          out[id] = 1;
        }
      }
    }
  }
  return out;
}

/**
 * Solves a VoxelGrid into an interlocking, physically buildable Kawada NanoBlock assembly.
 */
export function solveBricksFromVoxels(
  grid: VoxelGrid,
  options: SolverOptions
): SolveResult {
  const { sizeX, sizeY, sizeZ, normals } = grid;
  const idxOf = (x: number, y: number, z: number) => (y * sizeZ + z) * sizeX + x;

  const primaryLayout = solveCoreLayout(grid, options);
  let workingBricks = primaryLayout.bricks;
  let report = primaryLayout.report;
  let omittedInteriorBricks = 0;
  let savedBricks = 0;
  let hollowedVoxels = grid.hollowedVoxelCount;

  // Phase 2.5: Structurally-verified interior brick omission (smart_hollow)
  if (options.hollowMode === 'smart_hollow') {
    let hollowCand = {
      bricks: workingBricks,
      report,
      omittedCount: 0,
    };
    if (hollowCand.report.isBuildable) {
      hollowCand = pruneRedundantInteriorBricks(
        hollowCand.bricks,
        grid,
        options.baseplate,
        hollowCand.report
      );
    }

    if (grid.solidOccupied && grid.solidColorIndex) {
      const solidGridView: VoxelGrid = {
        ...grid,
        occupied: grid.solidOccupied,
        colorIndex: grid.solidColorIndex,
        isInterior: buildSolidIsInterior(grid.solidOccupied, sizeX, sizeY, sizeZ),
      };
      const solidRaw = solveCoreLayout(solidGridView, options);
      const solidBaselineCount = solidRaw.bricks.length;
      let solidPrunedCand = {
        bricks: solidRaw.bricks,
        report: solidRaw.report,
        omittedCount: 0,
      };
      if (solidPrunedCand.report.isBuildable) {
        solidPrunedCand = pruneRedundantInteriorBricks(
          solidPrunedCand.bricks,
          solidGridView,
          options.baseplate,
          solidPrunedCand.report
        );
      }

      const hollowWins =
        hollowCand.report.isBuildable &&
        (!solidPrunedCand.report.isBuildable ||
          hollowCand.bricks.length <= solidPrunedCand.bricks.length);

      const winner = hollowWins ? hollowCand : solidPrunedCand;
      workingBricks = winner.bricks;
      report = winner.report;
      omittedInteriorBricks = winner.omittedCount;
      savedBricks = Math.max(0, solidBaselineCount - winner.bricks.length);
      hollowedVoxels = hollowWins ? grid.hollowedVoxelCount : 0;
    } else {
      workingBricks = hollowCand.bricks;
      report = hollowCand.report;
      omittedInteriorBricks = hollowCand.omittedCount;
    }
  }

  // Phase 3: Optional Top-Surface Polish Pass (Slopes / Rounds / Flats)
  // Strictly inspects bricks that have ZERO occupied cells resting directly above them!
  let slopeBricks = 0;
  let roundBricks = 0;
  let flatBricks = 0;

  if (options.useSlopes || options.useRounds || options.useFlats) {
    const ownerMap = new Map<string, PlacedBrick>();
    for (const b of workingBricks) {
      for (const c of getBrickOccupiedCells(b)) {
        ownerMap.set(cellKey(c.x, c.y, c.z), b);
      }
    }

    const hasBrickAbove = (b: PlacedBrick): boolean => {
      for (const c of getBrickOccupiedCells(b)) {
        if (ownerMap.has(cellKey(c.x, c.y + 1, c.z))) return true;
      }
      return false;
    };

    const countHorizontalNeighbors = (b: PlacedBrick): number => {
      const seen = new Set<string>();
      for (const c of getBrickOccupiedCells(b)) {
        for (const [nx, nz] of [
          [c.x + 1, c.z],
          [c.x - 1, c.z],
          [c.x, c.z + 1],
          [c.x, c.z - 1],
        ]) {
          const nb = ownerMap.get(cellKey(nx, c.y, nz));
          if (nb && nb.id !== b.id) seen.add(nb.id);
        }
      }
      return seen.size;
    };

    for (let i = 0; i < workingBricks.length; i++) {
      const b = workingBricks[i];
      if (b.isAutoSupport) continue;
      if (hasBrickAbove(b)) continue; // NEVER convert a brick carrying another brick!

      let converted = false;

      // Try Slope conversion for exposed b1x2 or b2x2 adjacent to a higher layer
      if (options.useSlopes && (b.partId === 'b1x2' || b.partId === 'b2x2')) {
        const slopePartId = b.partId === 'b1x2' ? 's1x2' : 's2x2';
        let bestRot: Rotation90 | null = null;
        let bestScore = -1;

        for (const rot of getValidRotations(slopePartId)) {
          const sSpec = getRotatedPartSpec(slopePartId, rot);
          const bSpec = getRotatedPartSpec(b.partId, b.rotation);
          if (sSpec.width !== bSpec.width || sSpec.depth !== bSpec.depth) continue;
          if (!sSpec.slopeDownDir) continue;

          // Stud side must abut higher brick at y+1; slopeDownDir side should face air
          const highCells = sSpec.studCells.map((sc) => ({ x: b.x + sc.dx, z: b.z + sc.dz }));
          const lowCells = sSpec.cells.filter(
            (c) => !sSpec.studCells.some((sc) => sc.dx === c.dx && sc.dz === c.dz)
          );

          let highBacked = 0;
          for (const hc of highCells) {
            const backX = hc.x - sSpec.slopeDownDir.x;
            const backZ = hc.z - sSpec.slopeDownDir.z;
            if (ownerMap.has(cellKey(backX, b.y + 1, backZ))) highBacked++;
          }
          let lowOpen = 0;
          for (const lc of lowCells) {
            const fwdX = b.x + lc.dx + sSpec.slopeDownDir.x;
            const fwdZ = b.z + lc.dz + sSpec.slopeDownDir.z;
            if (!ownerMap.has(cellKey(fwdX, b.y, fwdZ))) lowOpen++;
          }

          if (highBacked > 0 && lowOpen > 0) {
            // Check mesh surface normal alignment if available
            let normalDot = 0;
            for (const c of sSpec.cells) {
              const cx = b.x + c.dx;
              const cz = b.z + c.dz;
              if (cx >= 0 && cx < sizeX && cz >= 0 && cz < sizeZ && b.y < sizeY) {
                const vid = idxOf(cx, b.y, cz);
                normalDot +=
                  normals[vid * 3] * sSpec.slopeDownDir.x +
                  normals[vid * 3 + 2] * sSpec.slopeDownDir.z +
                  Math.max(0, normals[vid * 3 + 1]) * 0.4;
              }
            }
            const sc = highBacked * 10 + lowOpen * 5 + normalDot;
            if (sc > bestScore) {
              bestScore = sc;
              bestRot = rot;
            }
          }
        }

        if (bestRot !== null && bestScore > 0) {
          workingBricks[i] = { ...b, partId: slopePartId, rotation: bestRot };
          slopeBricks++;
          converted = true;
        }
      }

      // Try Round conversion for exposed isolated 1x1 or 2x2 tips/pillars
      if (!converted && options.useRounds) {
        if (b.partId === 'b1x1' && countHorizontalNeighbors(b) <= 1) {
          workingBricks[i] = { ...b, partId: 'r1x1', rotation: 0 };
          roundBricks++;
          converted = true;
        } else if (b.partId === 'b2x2' && countHorizontalNeighbors(b) === 0) {
          workingBricks[i] = { ...b, partId: 'r2x2', rotation: 0 };
          roundBricks++;
          converted = true;
        }
      }

      // Try Flat conversion for top exposed basic bricks when useFlats is enabled
      if (!converted && options.useFlats) {
        const flatMap: Record<string, string> = {
          b1x1: 'f1x1',
          b1x2: 'f1x2',
          b1x4: 'f1x4',
          b2x2: 'f2x2',
          b2x4: 'f2x4',
        };
        const flatId = flatMap[b.partId];
        if (flatId) {
          workingBricks[i] = { ...b, partId: flatId };
          flatBricks++;
        }
      }
    }
  }

  report = validateBuildability(workingBricks, options.baseplate);

  let recommendedBaseplate: BaseplateOption | undefined;
  if (report.disconnectedComponentCount > 1 && options.baseplate === 'none') {
    const spanX = report.baseBounds.maxX - report.baseBounds.minX + 1;
    const spanZ = report.baseBounds.maxZ - report.baseBounds.minZ + 1;
    recommendedBaseplate = Math.max(spanX, spanZ) <= 10 ? '10x10' : '20x20';
  }

  const autoSupportBricks = workingBricks.filter((b) => b.isAutoSupport).length;

  return {
    bricks: workingBricks,
    report,
    recommendedBaseplate,
    stats: {
      autoSupportBricks,
      slopeBricks,
      roundBricks,
      flatBricks,
      hollowedVoxels,
      omittedInteriorBricks,
      savedBricks,
    },
  };
}

/**
 * Re-optimizes/merges bricks on a single user-edited layer without modifying other layers
 * and while preserving every stud required by layerY + 1 above!
 */
export function retileSingleLayer(
  allBricks: PlacedBrick[],
  layerY: number,
  options: { useCornerBricks: boolean }
): PlacedBrick[] {
  const otherBricks = allBricks.filter((b) => b.y !== layerY);
  const layerBricks = allBricks.filter((b) => b.y === layerY);
  if (layerBricks.length === 0) return allBricks;

  // Map required stud positions from layerY + 1 bricks
  const requiredStuds = new Set<string>();
  for (const ub of allBricks) {
    if (ub.y === layerY + 1) {
      for (const c of getBrickOccupiedCells(ub)) {
        requiredStuds.add(`${c.x},${c.z}`);
      }
    }
  }

  // Only re-tile basic bricks (leave user-placed slopes/rounds/flats/nikoichi intact!)
  const keepSpecials: PlacedBrick[] = [];
  const cellColor = new Map<string, string>();
  const cellSupportFlag = new Map<string, boolean>();
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;

  for (const b of layerBricks) {
    const part = getPartById(b.partId);
    if (part.category !== 'basic' && part.category !== 'corner') {
      keepSpecials.push(b);
      continue;
    }
    for (const c of getBrickOccupiedCells(b)) {
      const k = `${c.x},${c.z}`;
      cellColor.set(k, b.colorId);
      cellSupportFlag.set(k, Boolean(b.isAutoSupport));
      if (c.x < minX) minX = c.x;
      if (c.x > maxX) maxX = c.x;
      if (c.z < minZ) minZ = c.z;
      if (c.z > maxZ) maxZ = c.z;
    }
  }

  if (cellColor.size === 0) return allBricks;

  // Below layer studs for interlocking preference
  const belowStudOwner = new Map<string, string>();
  if (layerY > 0) {
    for (const lb of allBricks) {
      if (lb.y === layerY - 1) {
        for (const s of getBrickStudCells(lb)) {
          belowStudOwner.set(`${s.x},${s.z}`, lb.id);
        }
      }
    }
  }

  const candidateIds = BASIC_AND_CORNER_CANDIDATES.filter((id) =>
    id === 'c2x2_L' ? options.useCornerBricks : true
  );

  const covered = new Set<string>();
  const merged: PlacedBrick[] = [];
  let seq = Date.now() % 100000;

  for (let z = minZ; z <= maxZ; z++) {
    for (let x = minX; x <= maxX; x++) {
      const k = `${x},${z}`;
      if (!cellColor.has(k) || covered.has(k)) continue;
      const targetCol = cellColor.get(k)!;
      const targetSup = cellSupportFlag.get(k)!;

      let best: {
        partId: string;
        rotation: Rotation90;
        bx: number;
        bz: number;
        score: number;
      } | null = null;

      for (const partId of candidateIds) {
        for (const rot of getValidRotations(partId)) {
          const spec = getRotatedPartSpec(partId, rot);
          for (const anchor of spec.cells) {
            const bx = x - anchor.dx;
            const bz = z - anchor.dz;

            let valid = true;
            let supported = 0;
            const belowSet = new Set<string>();
            for (const c of spec.cells) {
              const ck = `${bx + c.dx},${bz + c.dz}`;
              if (
                covered.has(ck) ||
                cellColor.get(ck) !== targetCol ||
                cellSupportFlag.get(ck) !== targetSup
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
            if (layerY > 0 && supported === 0) continue;

            // Ensure required upper studs are provided (always true for basic/corner, extra safety check)
            const studSet = new Set(spec.studCells.map((s) => `${bx + s.dx},${bz + s.dz}`));
            for (const c of spec.cells) {
              const ck = `${bx + c.dx},${bz + c.dz}`;
              if (requiredStuds.has(ck) && !studSet.has(ck)) {
                valid = false;
                break;
              }
            }
            if (!valid) continue;

            const score =
              spec.cells.length * 12 +
              Math.max(0, belowSet.size - 1) * 28 +
              (partId === 'b1x1' ? -30 : 0);
            if (!best || score > best.score) {
              best = { partId, rotation: rot, bx, bz, score };
            }
          }
        }
      }

      if (best) {
        const spec = getRotatedPartSpec(best.partId, best.rotation);
        for (const c of spec.cells) {
          covered.add(`${best.bx + c.dx},${best.bz + c.dz}`);
        }
        merged.push({
          id: `nb_opt_${layerY}_${seq++}`,
          partId: best.partId,
          x: best.bx,
          y: layerY,
          z: best.bz,
          rotation: best.rotation,
          colorId: targetCol,
          isAutoSupport: targetSup || undefined,
        });
      }
    }
  }

  return [...otherBricks, ...keepSpecials, ...merged];
}
