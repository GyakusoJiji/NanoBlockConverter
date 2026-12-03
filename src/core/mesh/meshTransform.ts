import { ImportedMeshData, ModelEditState } from '../importers/types';
import { STUD_PITCH_MM } from '../nanoblock/constants';

export interface TransformedMesh {
  positions: Float32Array;
  triangleSlotIndices: Uint16Array;
  slotColorsHex: string[];
  bounds: {
    min: [number, number, number];
    max: [number, number, number];
    size: [number, number, number];
  };
  triangleCount: number;
  scaleFactorToNanoMm: number;
}

type Pt = [number, number, number];

function rotateEulerXYZ(x: number, y: number, z: number, rxDeg: number, ryDeg: number, rzDeg: number): Pt {
  const rx = (rxDeg * Math.PI) / 180;
  const ry = (ryDeg * Math.PI) / 180;
  const rz = (rzDeg * Math.PI) / 180;

  let px = x;
  let py = y;
  let pz = z;

  if (rx !== 0) {
    const c = Math.cos(rx);
    const s = Math.sin(rx);
    const ny = py * c - pz * s;
    const nz = py * s + pz * c;
    py = ny;
    pz = nz;
  }
  if (ry !== 0) {
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    const nx = px * c + pz * s;
    const nz = -px * s + pz * c;
    px = nx;
    pz = nz;
  }
  if (rz !== 0) {
    const c = Math.cos(rz);
    const s = Math.sin(rz);
    const nx = px * c - py * s;
    const ny = px * s + py * c;
    px = nx;
    py = ny;
  }
  return [px, py, pz];
}

function clipPolygonPlane(
  poly: Pt[],
  axis: 0 | 1 | 2,
  bound: number,
  keepGreaterEqual: boolean
): Pt[] {
  if (poly.length === 0) return [];
  const out: Pt[] = [];
  const inside = (p: Pt) => (keepGreaterEqual ? p[axis] >= bound - 1e-6 : p[axis] <= bound + 1e-6);

  for (let i = 0; i < poly.length; i++) {
    const cur = poly[i];
    const prev = poly[(i + poly.length - 1) % poly.length];
    const curIn = inside(cur);
    const prevIn = inside(prev);

    const intersect = (): Pt => {
      const d = cur[axis] - prev[axis];
      const t = Math.abs(d) < 1e-9 ? 0 : (bound - prev[axis]) / d;
      const clampedT = Math.max(0, Math.min(1, t));
      return [
        prev[0] + (cur[0] - prev[0]) * clampedT,
        prev[1] + (cur[1] - prev[1]) * clampedT,
        prev[2] + (cur[2] - prev[2]) * clampedT,
      ];
    };

    if (curIn) {
      if (!prevIn) out.push(intersect());
      out.push(cur);
    } else if (prevIn) {
      out.push(intersect());
    }
  }
  return out;
}

function clipTriangleToBox(
  v0: Pt,
  v1: Pt,
  v2: Pt,
  minB: Pt,
  maxB: Pt
): Pt[][] {
  let poly: Pt[] = [v0, v1, v2];
  poly = clipPolygonPlane(poly, 0, minB[0], true);
  poly = clipPolygonPlane(poly, 0, maxB[0], false);
  poly = clipPolygonPlane(poly, 1, minB[1], true);
  poly = clipPolygonPlane(poly, 1, maxB[1], false);
  poly = clipPolygonPlane(poly, 2, minB[2], true);
  poly = clipPolygonPlane(poly, 2, maxB[2], false);
  if (poly.length < 3) return [];
  const tris: Pt[][] = [];
  for (let i = 1; i < poly.length - 1; i++) {
    tris.push([poly[0], poly[i], poly[i + 1]]);
  }
  return tris;
}

function simplifyByVertexClustering(
  positions: Float32Array,
  slots: Uint16Array,
  bounds: { min: Pt; max: Pt; size: Pt },
  level: 1 | 2 | 3
): { positions: Float32Array; slots: Uint16Array } {
  const maxDim = Math.max(bounds.size[0], bounds.size[1], bounds.size[2], 1e-4);
  const divisions = level === 1 ? 48 : level === 2 ? 28 : 16;
  const cellSize = maxDim / divisions;

  const clusterAccum = new Map<string, { sx: number; sy: number; sz: number; count: number; id: number }>();
  const vertClusterIds = new Int32Array(positions.length / 3);
  let nextId = 0;

  const keyFor = (x: number, y: number, z: number) => {
    const ix = Math.floor((x - bounds.min[0]) / cellSize);
    const iy = Math.floor((y - bounds.min[1]) / cellSize);
    const iz = Math.floor((z - bounds.min[2]) / cellSize);
    return `${ix},${iy},${iz}`;
  };

  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i];
    const y = positions[i + 1];
    const z = positions[i + 2];
    const k = keyFor(x, y, z);
    let c = clusterAccum.get(k);
    if (!c) {
      c = { sx: 0, sy: 0, sz: 0, count: 0, id: nextId++ };
      clusterAccum.set(k, c);
    }
    c.sx += x;
    c.sy += y;
    c.sz += z;
    c.count++;
    vertClusterIds[i / 3] = c.id;
  }

  const centroids = new Float32Array(nextId * 3);
  for (const c of clusterAccum.values()) {
    centroids[c.id * 3] = c.sx / c.count;
    centroids[c.id * 3 + 1] = c.sy / c.count;
    centroids[c.id * 3 + 2] = c.sz / c.count;
  }

  const outPos: number[] = [];
  const outSlots: number[] = [];
  const triCount = slots.length;
  for (let t = 0; t < triCount; t++) {
    const c0 = vertClusterIds[t * 3];
    const c1 = vertClusterIds[t * 3 + 1];
    const c2 = vertClusterIds[t * 3 + 2];
    if (c0 === c1 || c1 === c2 || c2 === c0) continue;
    outPos.push(
      centroids[c0 * 3],
      centroids[c0 * 3 + 1],
      centroids[c0 * 3 + 2],
      centroids[c1 * 3],
      centroids[c1 * 3 + 1],
      centroids[c1 * 3 + 2],
      centroids[c2 * 3],
      centroids[c2 * 3 + 1],
      centroids[c2 * 3 + 2]
    );
    outSlots.push(slots[t]);
  }

  // Fallback if aggressive clustering collapsed every triangle
  if (outSlots.length === 0) {
    return { positions, slots };
  }
  return {
    positions: new Float32Array(outPos),
    slots: new Uint16Array(outSlots),
  };
}

function computeBounds(positions: Float32Array): { min: Pt; max: Pt; size: Pt } {
  if (positions.length === 0) {
    return { min: [0, 0, 0], max: [0, 0, 0], size: [0, 0, 0] };
  }
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i];
    const y = positions[i + 1];
    const z = positions[i + 2];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return {
    min: [minX, minY, minZ],
    max: [maxX, maxY, maxZ],
    size: [maxX - minX, maxY - minY, maxZ - minZ],
  };
}

/**
 * Applies rotation, mirroring, axis scaling, 6-plane crop, vertex-clustering simplification,
 * auto-grounding, and uniform scaling to target NanoBlock millimeter dimensions.
 */
export function applyModelEdits(
  mesh: ImportedMeshData,
  edit: ModelEditState
): TransformedMesh {
  const srcPos = mesh.positions;
  const srcTriCount = mesh.triangleSlotIndices.length;
  const rotFlipPos = new Float32Array(srcPos.length);

  const flipX = edit.flipX ? -1 : 1;
  const flipY = edit.flipY ? -1 : 1;
  const flipZ = edit.flipZ ? -1 : 1;
  const sx = Math.max(0.1, edit.scaleX);
  const sy = Math.max(0.1, edit.scaleY);
  const sz = Math.max(0.1, edit.scaleZ);

  const centerY = (mesh.bounds.min[1] + mesh.bounds.max[1]) * 0.5;
  const centerX = (mesh.bounds.min[0] + mesh.bounds.max[0]) * 0.5;
  const centerZ = (mesh.bounds.min[2] + mesh.bounds.max[2]) * 0.5;

  const flipSign = flipX * flipY * flipZ;

  for (let t = 0; t < srcTriCount; t++) {
    const base = t * 9;
    for (let v = 0; v < 3; v++) {
      // Preserve outward winding if odd number of flips
      const srcV = flipSign < 0 && v > 0 ? (v === 1 ? 2 : 1) : v;
      const ix = base + srcV * 3;
      const lx = (srcPos[ix] - centerX) * sx * flipX;
      const ly = (srcPos[ix + 1] - centerY) * sy * flipY;
      const lz = (srcPos[ix + 2] - centerZ) * sz * flipZ;
      const [rx, ry, rz] = rotateEulerXYZ(lx, ly, lz, edit.rotX, edit.rotY, edit.rotZ);
      rotFlipPos[base + v * 3] = rx;
      rotFlipPos[base + v * 3 + 1] = ry;
      rotFlipPos[base + v * 3 + 2] = rz;
    }
  }

  let curPos: Float32Array = rotFlipPos;
  let curSlots: Uint16Array = new Uint16Array(mesh.triangleSlotIndices);
  let bounds = computeBounds(curPos);

  // Apply crop if any bound differs from [0, 1]
  const hasCrop =
    edit.crop.minX > 0.001 ||
    edit.crop.maxX < 0.999 ||
    edit.crop.minY > 0.001 ||
    edit.crop.maxY < 0.999 ||
    edit.crop.minZ > 0.001 ||
    edit.crop.maxZ < 0.999;

  if (hasCrop && curSlots.length > 0) {
    const cMin: Pt = [
      bounds.min[0] + bounds.size[0] * Math.min(edit.crop.minX, edit.crop.maxX - 0.02),
      bounds.min[1] + bounds.size[1] * Math.min(edit.crop.minY, edit.crop.maxY - 0.02),
      bounds.min[2] + bounds.size[2] * Math.min(edit.crop.minZ, edit.crop.maxZ - 0.02),
    ];
    const cMax: Pt = [
      bounds.min[0] + bounds.size[0] * Math.max(edit.crop.maxX, edit.crop.minX + 0.02),
      bounds.min[1] + bounds.size[1] * Math.max(edit.crop.maxY, edit.crop.minY + 0.02),
      bounds.min[2] + bounds.size[2] * Math.max(edit.crop.maxZ, edit.crop.minZ + 0.02),
    ];

    const clippedPos: number[] = [];
    const clippedSlots: number[] = [];
    for (let t = 0; t < curSlots.length; t++) {
      const b = t * 9;
      const v0: Pt = [curPos[b], curPos[b + 1], curPos[b + 2]];
      const v1: Pt = [curPos[b + 3], curPos[b + 4], curPos[b + 5]];
      const v2: Pt = [curPos[b + 6], curPos[b + 7], curPos[b + 8]];
      const tris = clipTriangleToBox(v0, v1, v2, cMin, cMax);
      for (const tri of tris) {
        clippedPos.push(...tri[0], ...tri[1], ...tri[2]);
        clippedSlots.push(curSlots[t]);
      }
    }
    if (clippedSlots.length > 0) {
      curPos = new Float32Array(clippedPos);
      curSlots = new Uint16Array(clippedSlots);
      bounds = computeBounds(curPos);
    }
  }

  // Apply vertex-clustering simplification if requested
  if (
    (edit.simplifyLevel === 1 || edit.simplifyLevel === 2 || edit.simplifyLevel === 3) &&
    curSlots.length > 12
  ) {
    const simplified = simplifyByVertexClustering(curPos, curSlots, bounds, edit.simplifyLevel);
    curPos = simplified.positions;
    curSlots = simplified.slots;
    bounds = computeBounds(curPos);
  }

  // Scale to physical NanoBlock target mm
  const rawMax = Math.max(bounds.size[0], bounds.size[1], bounds.size[2], 1e-5);
  const effectiveStuds = Math.max(4, edit.targetStuds * (edit.scalePercent / 100));
  const targetMaxMm = effectiveStuds * STUD_PITCH_MM;
  const scaleFactor = targetMaxMm / rawMax;

  const cx = (bounds.min[0] + bounds.max[0]) * 0.5;
  const cz = (bounds.min[2] + bounds.max[2]) * 0.5;
  const dy = edit.autoGround ? bounds.min[1] : (bounds.min[1] + bounds.max[1]) * 0.5;

  for (let i = 0; i < curPos.length; i += 3) {
    curPos[i] = (curPos[i] - cx) * scaleFactor;
    curPos[i + 1] = (curPos[i + 1] - dy) * scaleFactor;
    curPos[i + 2] = (curPos[i + 2] - cz) * scaleFactor;
  }

  const finalBounds = computeBounds(curPos);
  if (!edit.autoGround && finalBounds.min[1] < 0) {
    // Keep minY >= 0 for physical build plate placement even when ungrounded
    const lift = -finalBounds.min[1];
    for (let i = 1; i < curPos.length; i += 3) curPos[i] += lift;
    finalBounds.min[1] += lift;
    finalBounds.max[1] += lift;
  }

  const slotColorsHex = mesh.materialSlots.map((slot, idx) => {
    if (edit.slotColorOverrides[idx]) {
      return edit.slotColorOverrides[idx];
    }
    if (mesh.sourceFormat === 'stl' && mesh.materialSlots.length === 1 && idx === 0) {
      return edit.defaultColorHex;
    }
    return slot.colorHex;
  });

  return {
    positions: curPos,
    triangleSlotIndices: curSlots,
    slotColorsHex,
    bounds: finalBounds,
    triangleCount: curSlots.length,
    scaleFactorToNanoMm: scaleFactor,
  };
}
