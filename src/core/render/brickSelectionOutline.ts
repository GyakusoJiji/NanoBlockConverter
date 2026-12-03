import { getRotatedPartSpec, Rotation90 } from '../nanoblock/catalog';

export interface BrickOutlineEdge {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

export interface BrickOutlineCorner {
  x: number;
  z: number;
}

export interface BrickOutlineData {
  horizontalEdges: BrickOutlineEdge[];
  cornerVertices: BrickOutlineCorner[];
}

/**
 * Computes the exact outer perimeter horizontal edges and corner vertices
 * (in stud grid units relative to the brick's (x, z) anchor) for any Kawada part,
 * merging collinear segments so rectangles yield 4 edges and L-corners yield 6 edges.
 */
export function computeBrickOutlineEdges(
  partId: string,
  rotation: Rotation90
): BrickOutlineData {
  const spec = getRotatedPartSpec(partId, rotation);
  const cellSet = new Set(spec.cells.map((c) => `${c.dx},${c.dz}`));

  // Group boundary unit segments by axis & fixed coordinate so collinear segments merge cleanly
  // Horizontal along X (fixed z): intervals [x, x+1]
  const xEdgesByZ = new Map<number, number[]>();
  // Horizontal along Z (fixed x): intervals [z, z+1]
  const zEdgesByX = new Map<number, number[]>();

  const addSeg = (map: Map<number, number[]>, key: number, start: number) => {
    const arr = map.get(key) ?? [];
    arr.push(start);
    map.set(key, arr);
  };

  for (const c of spec.cells) {
    if (!cellSet.has(`${c.dx},${c.dz - 1}`)) addSeg(xEdgesByZ, c.dz, c.dx);
    if (!cellSet.has(`${c.dx},${c.dz + 1}`)) addSeg(xEdgesByZ, c.dz + 1, c.dx);
    if (!cellSet.has(`${c.dx - 1},${c.dz}`)) addSeg(zEdgesByX, c.dx, c.dz);
    if (!cellSet.has(`${c.dx + 1},${c.dz}`)) addSeg(zEdgesByX, c.dx + 1, c.dz);
  }

  const horizontalEdges: BrickOutlineEdge[] = [];

  for (const [z, starts] of xEdgesByZ.entries()) {
    starts.sort((a, b) => a - b);
    let runStart = starts[0];
    let runEnd = starts[0] + 1;
    for (let i = 1; i < starts.length; i++) {
      if (starts[i] === runEnd) {
        runEnd++;
      } else {
        horizontalEdges.push({ x0: runStart, z0: z, x1: runEnd, z1: z });
        runStart = starts[i];
        runEnd = starts[i] + 1;
      }
    }
    horizontalEdges.push({ x0: runStart, z0: z, x1: runEnd, z1: z });
  }

  for (const [x, starts] of zEdgesByX.entries()) {
    starts.sort((a, b) => a - b);
    let runStart = starts[0];
    let runEnd = starts[0] + 1;
    for (let i = 1; i < starts.length; i++) {
      if (starts[i] === runEnd) {
        runEnd++;
      } else {
        horizontalEdges.push({ x0: x, z0: runStart, x1: x, z1: runEnd });
        runStart = starts[i];
        runEnd = starts[i] + 1;
      }
    }
    horizontalEdges.push({ x0: x, z0: runStart, x1: x, z1: runEnd });
  }

  // Outer corner vertices are endpoints of merged boundary segments (deduplicated)
  const cornerMap = new Map<string, BrickOutlineCorner>();
  for (const e of horizontalEdges) {
    cornerMap.set(`${e.x0},${e.z0}`, { x: e.x0, z: e.z0 });
    cornerMap.set(`${e.x1},${e.z1}`, { x: e.x1, z: e.z1 });
  }

  return {
    horizontalEdges,
    cornerVertices: Array.from(cornerMap.values()),
  };
}
