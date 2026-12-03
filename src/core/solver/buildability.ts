import {
  BaseplateOption,
  getBaseplateSize,
  getBrickOccupiedCells,
  getBrickStudCells,
} from '../nanoblock/catalog';
import { BuildabilityIssue, BuildabilityReport, PlacedBrick } from './types';

function cellKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

/**
 * Validates physical buildability of a NanoBlock assembly:
 * - No overlapping cells (collisions)
 * - Every brick above y=0 connects through real upward studs (never flats or sloped studless cells!)
 * - Reachability from y=0 ground (or unified baseplate)
 * - Cantilever balance & 1-stud weak-joint detection
 */
export function validateBuildability(
  bricks: PlacedBrick[],
  baseplate: BaseplateOption = 'none'
): BuildabilityReport {
  if (bricks.length === 0) {
    return {
      isBuildable: true,
      score: 100,
      totalBricks: 0,
      totalCells: 0,
      collisionCount: 0,
      floatingBrickIds: [],
      unsupportedBrickIds: [],
      unstableCantileverIds: [],
      weakJointBrickIds: [],
      disconnectedComponentCount: 0,
      interlockingCrossSeamRatio: 1,
      baseBounds: { minX: 0, maxX: 0, minZ: 0, maxZ: 0 },
      issues: [],
    };
  }

  const occupiedByCell = new Map<string, string>();
  const studOwnerByCell = new Map<string, string>();
  const brickCellsMap = new Map<string, Array<{ x: number; y: number; z: number }>>();
  const brickById = new Map<string, PlacedBrick>();

  const collisionBrickIds = new Set<string>();
  let collisionCount = 0;
  let totalCells = 0;

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const b of bricks) {
    brickById.set(b.id, b);
    const cells = getBrickOccupiedCells(b);
    brickCellsMap.set(b.id, cells);
    totalCells += cells.length;

    for (const c of cells) {
      if (c.x < minX) minX = c.x;
      if (c.x > maxX) maxX = c.x;
      if (c.z < minZ) minZ = c.z;
      if (c.z > maxZ) maxZ = c.z;

      const k = cellKey(c.x, c.y, c.z);
      const existing = occupiedByCell.get(k);
      if (existing) {
        collisionCount++;
        collisionBrickIds.add(existing);
        collisionBrickIds.add(b.id);
      } else {
        occupiedByCell.set(k, b.id);
      }
    }

    const studs = getBrickStudCells(b);
    for (const s of studs) {
      studOwnerByCell.set(cellKey(s.x, s.y, s.z), b.id);
    }
  }

  // Build bidirectional stud-interlocking graph & check direct vertical support
  const adj = new Map<string, Set<string>>();
  for (const b of bricks) adj.set(b.id, new Set());

  const unsupportedBrickIds: string[] = [];
  const unstableCantileverIds: string[] = [];
  let upperBrickCount = 0;
  let crossSeamCount = 0;

  for (const b of bricks) {
    if (b.y === 0) continue;
    upperBrickCount++;
    const cells = brickCellsMap.get(b.id)!;

    const supportingBelow = new Set<string>();
    const supportedCells: Array<{ x: number; z: number }> = [];

    for (const c of cells) {
      const belowOwner = studOwnerByCell.get(cellKey(c.x, c.y - 1, c.z));
      if (belowOwner) {
        supportingBelow.add(belowOwner);
        supportedCells.push({ x: c.x, z: c.z });
        adj.get(b.id)!.add(belowOwner);
        adj.get(belowOwner)!.add(b.id);
      }
    }

    if (supportedCells.length === 0) {
      unsupportedBrickIds.push(b.id);
      continue;
    }

    if (supportingBelow.size >= 2) {
      crossSeamCount++;
    }

    // Check cantilever stability: center of mass vs supported bounding box & fraction
    const supportFraction = supportedCells.length / cells.length;
    let cx = 0;
    let cz = 0;
    for (const c of cells) {
      cx += c.x;
      cz += c.z;
    }
    cx /= cells.length;
    cz /= cells.length;

    let sMinX = Infinity, sMaxX = -Infinity, sMinZ = Infinity, sMaxZ = -Infinity;
    for (const sc of supportedCells) {
      if (sc.x < sMinX) sMinX = sc.x;
      if (sc.x > sMaxX) sMaxX = sc.x;
      if (sc.z < sMinZ) sMinZ = sc.z;
      if (sc.z > sMaxZ) sMaxZ = sc.z;
    }

    const overhangDistX = Math.max(0, sMinX - cx, cx - sMaxX);
    const overhangDistZ = Math.max(0, sMinZ - cz, cz - sMaxZ);
    if (
      (supportFraction < 0.49 && cells.length >= 3) ||
      overhangDistX > 1.05 ||
      overhangDistZ > 1.05
    ) {
      unstableCantileverIds.push(b.id);
    }
  }

  // Baseplate connectivity: if enabled, unite all y=0 bricks sitting within the baseplate footprint
  const bpSize = getBaseplateSize(baseplate);
  const groundBricks = bricks.filter((b) => b.y === 0);
  if (bpSize > 0 && groundBricks.length > 1) {
    // Center baseplate over model bounds
    const spanX = maxX - minX + 1;
    const spanZ = maxZ - minZ + 1;
    const bpMinX = minX - Math.floor((bpSize - spanX) / 2);
    const bpMinZ = minZ - Math.floor((bpSize - spanZ) / 2);
    const bpMaxX = bpMinX + bpSize - 1;
    const bpMaxZ = bpMinZ + bpSize - 1;

    const onBaseplate: PlacedBrick[] = [];
    for (const gb of groundBricks) {
      const cells = brickCellsMap.get(gb.id)!;
      if (cells.every((c) => c.x >= bpMinX && c.x <= bpMaxX && c.z >= bpMinZ && c.z <= bpMaxZ)) {
        onBaseplate.push(gb);
      }
    }
    for (let i = 1; i < onBaseplate.length; i++) {
      adj.get(onBaseplate[0].id)!.add(onBaseplate[i].id);
      adj.get(onBaseplate[i].id)!.add(onBaseplate[0].id);
    }
  }

  // BFS from all y === 0 bricks to identify floating bricks
  const groundedVisited = new Set<string>();
  const bfsQueue: string[] = [];
  for (const gb of groundBricks) {
    groundedVisited.add(gb.id);
    bfsQueue.push(gb.id);
  }
  let head = 0;
  while (head < bfsQueue.length) {
    const cur = bfsQueue[head++];
    for (const nxt of adj.get(cur)!) {
      if (!groundedVisited.has(nxt)) {
        groundedVisited.add(nxt);
        bfsQueue.push(nxt);
      }
    }
  }

  const floatingBrickIds: string[] = [];
  for (const b of bricks) {
    if (!groundedVisited.has(b.id)) {
      floatingBrickIds.push(b.id);
    }
  }

  // Count connected components across entire graph
  const compVisited = new Set<string>();
  let disconnectedComponentCount = 0;
  for (const b of bricks) {
    if (compVisited.has(b.id)) continue;
    disconnectedComponentCount++;
    const q = [b.id];
    compVisited.add(b.id);
    let qh = 0;
    while (qh < q.length) {
      const cur = q[qh++];
      for (const nxt of adj.get(cur)!) {
        if (!compVisited.has(nxt)) {
          compVisited.add(nxt);
          q.push(nxt);
        }
      }
    }
  }

  // Detect weak joints: bricks connected to only 1 neighbor that bridge >= 4 bricks (articulation / degree-1 upper)
  const weakJointBrickIds: string[] = [];
  for (const b of bricks) {
    const neighbors = adj.get(b.id)!;
    if (neighbors.size === 1 && b.y > 0) {
      // Check if it carries bricks above it or hangs from a single brick
      const cells = brickCellsMap.get(b.id)!;
      if (cells.length === 1) {
        // A 1x1 brick bridging upper layers with only 1 neighbor in total or 1 connection below
        let aboveCount = 0;
        for (const nId of neighbors) {
          if (brickById.get(nId)!.y > b.y) aboveCount++;
        }
        if (aboveCount > 0) weakJointBrickIds.push(b.id);
      }
    } else if (neighbors.size === 2 && b.y > 0) {
      // Single-stud bottleneck column connecting a layer below to >= 1 brick above
      const studs = getBrickStudCells(b);
      if (studs.length === 1) {
        let hasBelow = false;
        let hasAbove = false;
        for (const nId of neighbors) {
          const ny = brickById.get(nId)!.y;
          if (ny < b.y) hasBelow = true;
          if (ny > b.y) hasAbove = true;
        }
        if (hasBelow && hasAbove) {
          weakJointBrickIds.push(b.id);
        }
      }
    }
  }

  const interlockingCrossSeamRatio =
    upperBrickCount > 0 ? crossSeamCount / upperBrickCount : 1;

  const issues: BuildabilityIssue[] = [];
  if (collisionCount > 0) {
    issues.push({
      type: 'collision',
      severity: 'error',
      brickIds: Array.from(collisionBrickIds),
      messageJa: `ブロック同士が重なっています (${collisionCount}箇所)。`,
      messageEn: `Overlapping bricks detected (${collisionCount} collisions).`,
    });
  }
  if (floatingBrickIds.length > 0) {
    issues.push({
      type: 'floating',
      severity: 'error',
      brickIds: floatingBrickIds,
      messageJa: `接地面（1段目）につながっていない宙浮きブロックがあります (${floatingBrickIds.length}個)。`,
      messageEn: `Floating bricks not connected to the ground layer (${floatingBrickIds.length} bricks).`,
    });
  }
  if (unsupportedBrickIds.length > 0) {
    issues.push({
      type: 'unsupported',
      severity: 'error',
      brickIds: unsupportedBrickIds,
      messageJa: `真下にポッチの支えがないブロックがあります (${unsupportedBrickIds.length}個)。`,
      messageEn: `Bricks lacking stud support directly beneath them (${unsupportedBrickIds.length} bricks).`,
    });
  }
  if (disconnectedComponentCount > 1) {
    issues.push({
      type: 'multiple_bases',
      severity: bpSize > 0 ? 'warning' : 'error',
      brickIds: groundBricks.map((b) => b.id),
      messageJa:
        bpSize === 0
          ? `モデルが${disconnectedComponentCount}つの独立した塊に分かれています。10×10 / 20×20 ベースプレートをONにするか連結してください。`
          : `ベースプレート外の独立した塊が${disconnectedComponentCount}個あります。`,
      messageEn:
        bpSize === 0
          ? `Model is split into ${disconnectedComponentCount} disconnected parts. Enable a 10×10 / 20×20 baseplate or connect them.`
          : `${disconnectedComponentCount} disconnected parts remain outside the baseplate.`,
    });
  }
  if (unstableCantileverIds.length > 0) {
    issues.push({
      type: 'cantilever',
      severity: 'warning',
      brickIds: unstableCantileverIds,
      messageJa: `片持ち張り出しが大きく不安定なブロックがあります (${unstableCantileverIds.length}個)。`,
      messageEn: `Unstable cantilever bricks with excessive overhang (${unstableCantileverIds.length} bricks).`,
    });
  }
  if (weakJointBrickIds.length > 0) {
    issues.push({
      type: 'weak_joint',
      severity: 'warning',
      brickIds: weakJointBrickIds,
      messageJa: `1ポッチのみで支える細い接合部があります (${weakJointBrickIds.length}箇所)。`,
      messageEn: `Fragile single-stud bottleneck joints detected (${weakJointBrickIds.length} locations).`,
    });
  }

  let score = 100;
  score -= collisionCount * 25;
  score -= floatingBrickIds.length * 20;
  score -= unsupportedBrickIds.length * 18;
  score -= Math.max(0, disconnectedComponentCount - 1) * 15;
  score -= unstableCantileverIds.length * 4;
  score -= weakJointBrickIds.length * 2;
  score += Math.round((interlockingCrossSeamRatio - 0.5) * 8);
  score = Math.max(0, Math.min(100, score));

  const isBuildable =
    collisionCount === 0 &&
    floatingBrickIds.length === 0 &&
    unsupportedBrickIds.length === 0 &&
    disconnectedComponentCount <= 1;

  return {
    isBuildable,
    score,
    totalBricks: bricks.length,
    totalCells,
    collisionCount,
    floatingBrickIds,
    unsupportedBrickIds,
    unstableCantileverIds,
    weakJointBrickIds,
    disconnectedComponentCount,
    interlockingCrossSeamRatio,
    baseBounds: {
      minX: Number.isFinite(minX) ? minX : 0,
      maxX: Number.isFinite(maxX) ? maxX : 0,
      minZ: Number.isFinite(minZ) ? minZ : 0,
      maxZ: Number.isFinite(maxZ) ? maxZ : 0,
    },
    issues,
  };
}
