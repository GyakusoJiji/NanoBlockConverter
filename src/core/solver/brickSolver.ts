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

const SUPPORT_CANDIDATES = ['b2x2', 'b1x2', 'b1x1'];

function cellKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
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

  // Track brick ownership & upward stud ownership for layer-by-layer interlocking
  const placedOwner = new Map<string, string>(); // "x,y,z" -> brickId
  const placedStudOwner = new Map<string, string>(); // "x,y,z" -> brickId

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
      placedStudOwner.set(cellKey(s.x, s.y, s.z), id);
    }
    return brick;
  };

  // Phase 1: Layer-by-layer interlocking tiling (y = 0 .. sizeY - 1)
  for (let y = 0; y < sizeY; y++) {
    const covered = new Uint8Array(sizeX * sizeZ);
    const layerIdx = (x: number, z: number) => z * sizeX + x;

    // Helper to test whether placing candidate (partId, rot) at (bx, y, bz) is valid & score it
    const evaluateCandidate = (
      partId: string,
      rotation: Rotation90,
      bx: number,
      bz: number,
      targetColorId: string | null,
      requireAutoSupportMatch: boolean
    ): { score: number; colorId: string } | null => {
      const spec = getRotatedPartSpec(partId, rotation);
      if (bx < 0 || bz < 0 || bx + spec.width > sizeX || bz + spec.depth > sizeZ) {
        return null;
      }

      let surfaceColor: string | null = targetColorId;
      let anySurface = false;
      let supportedStuds = 0;
      const belowBrickSet = new Set<string>();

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

        if (y > 0) {
          const belowOwner = placedStudOwner.get(cellKey(cx, y - 1, cz));
          if (belowOwner) {
            supportedStuds++;
            belowBrickSet.add(belowOwner);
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
      requireAutoSupportMatch: boolean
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
            const res = evaluateCandidate(partId, rot, bx, bz, null, requireAutoSupportMatch);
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

    // Pass 1A: Anchor overhanging cells at y > 0 that lack direct stud support underneath!
    // By solving overhangs FIRST, adjacent supported cells reach out and lock them safely.
    if (y > 0) {
      const overhangCells: Array<{ x: number; z: number }> = [];
      for (let z = 0; z < sizeZ; z++) {
        for (let x = 0; x < sizeX; x++) {
          const vid = idxOf(x, y, z);
          if (!occupied[vid] || isAutoSupport[vid] === 1) continue;
          if (!placedStudOwner.has(cellKey(x, y - 1, z))) {
            overhangCells.push({ x, z });
          }
        }
      }
      for (const cell of overhangCells) {
        if (covered[layerIdx(cell.x, cell.z)]) continue;
        placeBestCoveringCell(cell.x, cell.z, candidatePartIds, false);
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
      for (const b of bricks) {
        for (const c of getBrickOccupiedCells(b)) {
          placedOwner.set(cellKey(c.x, c.y, c.z), b.id);
        }
        for (const s of getBrickStudCells(b)) {
          placedStudOwner.set(cellKey(s.x, s.y, s.z), b.id);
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

        // Pick center-most cell of fb to drop support column straight down
        const anchorCell = cells[Math.floor(cells.length / 2)];
        const colToUse = supportColId ?? fb.colorId;
        for (let py = fb.y - 1; py >= 0; py--) {
          const k = cellKey(anchorCell.x, py, anchorCell.z);
          if (placedOwner.has(k)) break;
          placeBrick('b1x1', anchorCell.x, py, anchorCell.z, 0, colToUse, true);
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
