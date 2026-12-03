import * as THREE from 'three';
import {
  getPartById,
  getRotatedPartSpec,
  Rotation90,
} from '../nanoblock/catalog';
import {
  BRICK_CLEARANCE_MM,
  LAYER_HEIGHT_MM,
  ROUND_RADIAL_SEGMENTS,
  STUD_DIAMETER_MM,
  STUD_HEIGHT_MM,
  STUD_PITCH_MM,
  STUD_RADIAL_SEGMENTS,
} from '../nanoblock/constants';

function mergeBufferGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  const nonIndexed = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  for (const g of nonIndexed) {
    totalVerts += g.attributes.position.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);

  let offset = 0;
  for (const g of nonIndexed) {
    const pos = g.attributes.position as THREE.BufferAttribute;
    if (!g.attributes.normal) g.computeVertexNormals();
    const norm = g.attributes.normal as THREE.BufferAttribute;
    positions.set(pos.array as Float32Array, offset);
    normals.set(norm.array as Float32Array, offset);
    offset += pos.count * 3;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Adds a Kawada-style hollow underside (top cap + outer skirt walls + internal Double-Ridge ribs)
 * for any rectangular brick or flat tile.
 */
function appendHollowRectBody(
  parts: THREE.BufferGeometry[],
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  bodyH: number,
  capThickness: number,
  widthCells: number,
  depthCells: number
) {
  const cavityTop = bodyH - capThickness;
  const w = WALL_THICKNESS_MM;
  const innerMinX = minX + w;
  const innerMaxX = maxX - w;
  const innerMinZ = minZ + w;
  const innerMaxZ = maxZ - w;

  // Solid top cap
  parts.push(makeBoxPart(minX, maxX, cavityTop, bodyH, minZ, maxZ));

  // 4 non-overlapping outer skirt walls
  parts.push(makeBoxPart(minX, maxX, 0, cavityTop, minZ, innerMinZ));
  parts.push(makeBoxPart(minX, maxX, 0, cavityTop, innerMaxZ, maxZ));
  parts.push(makeBoxPart(minX, innerMinX, 0, cavityTop, innerMinZ, innerMaxZ));
  parts.push(makeBoxPart(innerMaxX, maxX, 0, cavityTop, innerMinZ, innerMaxZ));

  // Internal Double-Ridge clutch ribs between adjacent stud cells
  const halfT = RIDGE_THICKNESS_MM * 0.5;
  for (let ix = 1; ix < widthCells; ix++) {
    const seamX = ix * STUD_PITCH_MM;
    for (const off of [-RIDGE_HALF_OFFSET_MM, RIDGE_HALF_OFFSET_MM]) {
      const rx = seamX + off;
      parts.push(
        makeBoxPart(rx - halfT, rx + halfT, RIDGE_Y_BOT_X, cavityTop, innerMinZ, innerMaxZ)
      );
    }
  }
  for (let iz = 1; iz < depthCells; iz++) {
    const seamZ = iz * STUD_PITCH_MM;
    for (const off of [-RIDGE_HALF_OFFSET_MM, RIDGE_HALF_OFFSET_MM]) {
      const rz = seamZ + off;
      parts.push(
        makeBoxPart(innerMinX, innerMaxX, RIDGE_Y_BOT_Z, cavityTop, rz - halfT, rz + halfT)
      );
    }
  }
}

/**
 * Builds a hollow cylindrical body (solid top cap + annular skirt wall + clipped 2x2 double-ridge).
 */
function appendHollowRoundBody(
  parts: THREE.BufferGeometry[],
  cx: number,
  cz: number,
  outerR: number,
  bodyH: number,
  capThickness: number,
  is2x2: boolean
) {
  const cavityTop = bodyH - capThickness;
  const innerR = outerR - WALL_THICKNESS_MM;

  // Solid top cap cylinder
  const capCyl = new THREE.CylinderGeometry(outerR, outerR, capThickness, ROUND_RADIAL_SEGMENTS);
  capCyl.translate(cx, cavityTop + capThickness * 0.5, cz);
  parts.push(capCyl);

  // Closed annular skirt wall from y=0..cavityTop between innerR and outerR
  const verts: number[] = [];
  const pushTri = (a: number[], b: number[], c: number[]) => {
    verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };
  const pushQuad = (a: number[], b: number[], c: number[], d: number[]) => {
    pushTri(a, b, c);
    pushTri(a, c, d);
  };

  const segs = ROUND_RADIAL_SEGMENTS;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const cos0 = Math.cos(a0);
    const sin0 = Math.sin(a0);
    const cos1 = Math.cos(a1);
    const sin1 = Math.sin(a1);

    const o0b = [cx + cos0 * outerR, 0, cz + sin0 * outerR];
    const o1b = [cx + cos1 * outerR, 0, cz + sin1 * outerR];
    const o0t = [cx + cos0 * outerR, cavityTop, cz + sin0 * outerR];
    const o1t = [cx + cos1 * outerR, cavityTop, cz + sin1 * outerR];

    const i0b = [cx + cos0 * innerR, 0, cz + sin0 * innerR];
    const i1b = [cx + cos1 * innerR, 0, cz + sin1 * innerR];
    const i0t = [cx + cos0 * innerR, cavityTop, cz + sin0 * innerR];
    const i1t = [cx + cos1 * innerR, cavityTop, cz + sin1 * innerR];

    // Outer wall (outward normal)
    pushQuad(o0b, o0t, o1t, o1b);
    // Inner cavity wall (inward normal)
    pushQuad(i0b, i1b, i1t, i0t);
    // Bottom rim (downward -Y normal)
    pushQuad(i0b, o0b, o1b, i1b);
    // Top rim (upward +Y normal, sealed under cap)
    pushQuad(i0t, i1t, o1t, o0t);
  }

  const skirtGeo = new THREE.BufferGeometry();
  skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  skirtGeo.computeVertexNormals();
  parts.push(skirtGeo);

  if (is2x2) {
    const halfT = RIDGE_THICKNESS_MM * 0.5;
    const maxOffset = RIDGE_HALF_OFFSET_MM + halfT;
    const chordHalf = Math.max(0.4, Math.sqrt(Math.max(0, innerR * innerR - maxOffset * maxOffset)) - 0.12);
    for (const off of [-RIDGE_HALF_OFFSET_MM, RIDGE_HALF_OFFSET_MM]) {
      parts.push(
        makeBoxPart(
          cx + off - halfT,
          cx + off + halfT,
          RIDGE_Y_BOT_X,
          cavityTop,
          cz - chordHalf,
          cz + chordHalf
        )
      );
      parts.push(
        makeBoxPart(
          cx - chordHalf,
          cx + chordHalf,
          RIDGE_Y_BOT_Z,
          cavityTop,
          cz + off - halfT,
          cz + off + halfT
        )
      );
    }
  }
}

/**
 * Builds a hollow 2x2 L-corner body (top cap + L-perimeter skirt walls + internal Double-Ridge ribs).
 */
function appendHollowLCornerBody(
  parts: THREE.BufferGeometry[],
  cells: Array<{ dx: number; dz: number }>,
  gap: number,
  bodyH: number,
  capThickness: number
) {
  const cavityTop = bodyH - capThickness;
  const w = WALL_THICKNESS_MM;
  const cellSet = new Set(cells.map((c) => `${c.dx},${c.dz}`));

  // Find pivot cell (has 2 orthogonal neighbors in L) and missing corner (ex, ez)
  let px = 0;
  let pz = 0;
  for (const c of cells) {
    const nx = cellSet.has(`${1 - c.dx},${c.dz}`);
    const nz = cellSet.has(`${c.dx},${1 - c.dz}`);
    if (nx && nz) {
      px = c.dx;
      pz = c.dz;
      break;
    }
  }
  const ex = 1 - px;
  const ez = 1 - pz;

  // Top cap across the 3 cells
  for (const c of cells) {
    const x0 = c.dx * STUD_PITCH_MM + (cellSet.has(`${c.dx - 1},${c.dz}`) ? 0 : gap);
    const x1 = (c.dx + 1) * STUD_PITCH_MM - (cellSet.has(`${c.dx + 1},${c.dz}`) ? 0 : gap);
    const z0 = c.dz * STUD_PITCH_MM + (cellSet.has(`${c.dx},${c.dz - 1}`) ? 0 : gap);
    const z1 = (c.dz + 1) * STUD_PITCH_MM - (cellSet.has(`${c.dx},${c.dz + 1}`) ? 0 : gap);
    parts.push(makeBoxPart(x0, x1, cavityTop, bodyH, z0, z1));
  }

  // Outer perimeter bounds of the L shape
  const minX = gap;
  const maxX = 2 * STUD_PITCH_MM - gap;
  const minZ = gap;
  const maxZ = 2 * STUD_PITCH_MM - gap;
  const midX = STUD_PITCH_MM;
  const midZ = STUD_PITCH_MM;

  // 1. Long outer wall along X on pivot's Z edge
  if (pz === 0) {
    parts.push(makeBoxPart(minX, maxX, 0, cavityTop, minZ, minZ + w));
  } else {
    parts.push(makeBoxPart(minX, maxX, 0, cavityTop, maxZ - w, maxZ));
  }

  // 2. Long outer wall along Z on pivot's X edge
  if (px === 0) {
    parts.push(
      makeBoxPart(minX, minX + w, 0, cavityTop, pz === 0 ? minZ + w : minZ, pz === 0 ? maxZ : maxZ - w)
    );
  } else {
    parts.push(
      makeBoxPart(maxX - w, maxX, 0, cavityTop, pz === 0 ? minZ + w : minZ, pz === 0 ? maxZ : maxZ - w)
    );
  }

  // 3. Arm-X end cap & inner concave wall facing missing cell (ex, ez)
  const armXMin = ex === 1 ? midX : minX;
  const armXMax = ex === 1 ? maxX : midX;
  const armXEndZ0 = pz === 0 ? minZ + w : midZ + gap;
  const armXEndZ1 = pz === 0 ? midZ - gap : maxZ - w;
  if (ex === 1) {
    parts.push(makeBoxPart(maxX - w, maxX, 0, cavityTop, armXEndZ0, armXEndZ1));
  } else {
    parts.push(makeBoxPart(minX, minX + w, 0, cavityTop, armXEndZ0, armXEndZ1));
  }
  const innerZ0 = pz === 0 ? midZ - gap - w : midZ + gap;
  const innerZ1 = pz === 0 ? midZ - gap : midZ + gap + w;
  const armXInnerStart = ex === 1 ? midX - gap - w : armXMin + w;
  const armXInnerEnd = ex === 1 ? armXMax - w : midX + gap + w;
  parts.push(makeBoxPart(armXInnerStart, armXInnerEnd, 0, cavityTop, innerZ0, innerZ1));

  // 4. Arm-Z end cap & inner concave wall facing missing cell (ex, ez)
  const armZMin = ez === 1 ? midZ : minZ;
  const armZMax = ez === 1 ? maxZ : midZ;
  const armZEndX0 = px === 0 ? minX + w : midX + gap;
  const armZEndX1 = px === 0 ? midX - gap : maxX - w;
  if (ez === 1) {
    parts.push(makeBoxPart(armZEndX0, armZEndX1, 0, cavityTop, maxZ - w, maxZ));
  } else {
    parts.push(makeBoxPart(armZEndX0, armZEndX1, 0, cavityTop, minZ, minZ + w));
  }
  const innerX0 = px === 0 ? midX - gap - w : midX + gap;
  const innerX1 = px === 0 ? midX - gap : midX + gap + w;
  const armZInnerStart = ez === 1 ? midZ - gap : armZMin + w;
  const armZInnerEnd = ez === 1 ? armZMax - w : midZ + gap;
  parts.push(makeBoxPart(innerX0, innerX1, 0, cavityTop, armZInnerStart, armZInnerEnd));

  // 5. Internal Double-Ridge ribs across both seams meeting the pivot cell
  const halfT = RIDGE_THICKNESS_MM * 0.5;
  const seamSpanZ0 = pz === 0 ? minZ + w : midZ + gap + w;
  const seamSpanZ1 = pz === 0 ? midZ - gap - w : maxZ - w;
  for (const off of [-RIDGE_HALF_OFFSET_MM, RIDGE_HALF_OFFSET_MM]) {
    parts.push(
      makeBoxPart(midX + off - halfT, midX + off + halfT, RIDGE_Y_BOT_X, cavityTop, seamSpanZ0, seamSpanZ1)
    );
  }
  const seamSpanX0 = px === 0 ? minX + w : midX + gap + w;
  const seamSpanX1 = px === 0 ? midX - gap - w : maxX - w;
  for (const off of [-RIDGE_HALF_OFFSET_MM, RIDGE_HALF_OFFSET_MM]) {
    parts.push(
      makeBoxPart(seamSpanX0, seamSpanX1, RIDGE_Y_BOT_Z, cavityTop, midZ + off - halfT, midZ + off + halfT)
    );
  }
}

/**
 * Builds the hollow high half of a 1x2 or 2x2 slope brick.
 */
function appendHollowHighSlopeHalf(
  parts: THREE.BufferGeometry[],
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  bodyH: number,
  capThickness: number,
  slopeDir: { x: number; z: number },
  is2x2: boolean
) {
  const cavityTop = bodyH - capThickness;
  const w = WALL_THICKNESS_MM;
  const innerMinX = minX + w;
  const innerMaxX = maxX - w;
  const innerMinZ = minZ + w;
  const innerMaxZ = maxZ - w;

  // Top cap
  parts.push(makeBoxPart(minX, maxX, cavityTop, bodyH, minZ, maxZ));

  // 4 skirt walls enclosing the high-half pocket
  parts.push(makeBoxPart(minX, maxX, 0, cavityTop, minZ, innerMinZ));
  parts.push(makeBoxPart(minX, maxX, 0, cavityTop, innerMaxZ, maxZ));
  parts.push(makeBoxPart(minX, innerMinX, 0, cavityTop, innerMinZ, innerMaxZ));
  parts.push(makeBoxPart(innerMaxX, maxX, 0, cavityTop, innerMinZ, innerMaxZ));

  // For 2x2 slope, add Double-Ridge across the 2 high stud cells
  if (is2x2) {
    const halfT = RIDGE_THICKNESS_MM * 0.5;
    if (Math.abs(slopeDir.x) > 0) {
      const seamZ = STUD_PITCH_MM;
      for (const off of [-RIDGE_HALF_OFFSET_MM, RIDGE_HALF_OFFSET_MM]) {
        parts.push(
          makeBoxPart(innerMinX, innerMaxX, RIDGE_Y_BOT_Z, cavityTop, seamZ + off - halfT, seamZ + off + halfT)
        );
      }
    } else {
      const seamX = STUD_PITCH_MM;
      for (const off of [-RIDGE_HALF_OFFSET_MM, RIDGE_HALF_OFFSET_MM]) {
        parts.push(
          makeBoxPart(seamX + off - halfT, seamX + off + halfT, RIDGE_Y_BOT_X, cavityTop, innerMinZ, innerMaxZ)
        );
      }
    }
  }
}

const WALL_THICKNESS_MM = 0.52;
const TOP_CAP_MM = 0.65;
const FLAT_CAP_MM = 0.45;
const RIDGE_HALF_OFFSET_MM = 0.36;
const RIDGE_THICKNESS_MM = 0.22;
const RIDGE_Y_BOT_X = 0.12;
const RIDGE_Y_BOT_Z = 0.14;

function makeBoxPart(
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number
): THREE.BufferGeometry {
  const w = maxX - minX;
  const h = maxY - minY;
  const d = maxZ - minZ;
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate((minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5);
  return g;
}

function makeStudAt(cx: number, yBase: number, cz: number): THREE.BufferGeometry {
  const r = STUD_DIAMETER_MM * 0.5;
  const g = new THREE.CylinderGeometry(r, r, STUD_HEIGHT_MM, STUD_RADIAL_SEGMENTS);
  g.translate(cx, yBase + STUD_HEIGHT_MM * 0.5, cz);
  return g;
}

/**
 * Builds an extruded wedge slope geometry spanning [minX..maxX, 0..H, minZ..maxZ],
 * where highSide is determined by slopeDownDir (the high edge has full height H,
 * sloping smoothly down to a 0.6mm lip at the opposite edge).
 */
function makeSlopeGeometry(
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  dir: { x: number; z: number }
): THREE.BufferGeometry {
  const H = LAYER_HEIGHT_MM;
  const lip = 0.55;

  // Height at each of the 4 corners (x0,z0), (x1,z0), (x1,z1), (x0,z1)
  const midX = (minX + maxX) * 0.5;
  const midZ = (minZ + maxZ) * 0.5;
  const heightAt = (x: number, z: number) => {
    const dot = (x - midX) * dir.x + (z - midZ) * dir.z;
    return dot > 0 ? lip : H;
  };

  const p00 = [minX, 0, minZ];
  const p10 = [maxX, 0, minZ];
  const p11 = [maxX, 0, maxZ];
  const p01 = [minX, 0, maxZ];

  const t00 = [minX, heightAt(minX, minZ), minZ];
  const t10 = [maxX, heightAt(maxX, minZ), minZ];
  const t11 = [maxX, heightAt(maxX, maxZ), maxZ];
  const t01 = [minX, heightAt(minX, maxZ), maxZ];

  const verts: number[] = [];
  const pushTri = (a: number[], b: number[], c: number[]) => {
    verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };
  const pushQuad = (a: number[], b: number[], c: number[], d: number[]) => {
    pushTri(a, b, c);
    pushTri(a, c, d);
  };

  // Bottom (-Y)
  pushQuad(p00, p10, p11, p01);
  // Top sloped surface (+Y)
  pushQuad(t01, t11, t10, t00);
  // -Z side
  pushQuad(p10, p00, t00, t10);
  // +Z side
  pushQuad(p01, p11, t11, t01);
  // -X side
  pushQuad(p00, p01, t01, t00);
  // +X side
  pushQuad(p11, p10, t10, t11);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

const geometryCache = new Map<string, THREE.BufferGeometry>();

/**
 * Returns a cached procedural Three.js BufferGeometry for (partId, rotation),
 * anchored with min-corner cell (0,0) occupying [0..4mm, 0..3.2mm, 0..4mm] (+ 1.8mm studs).
 */
export function getBrickGeometry(partId: string, rotation: Rotation90): THREE.BufferGeometry {
  const effectiveRot = (rotation % 4) as Rotation90;
  const key = `${partId}:${effectiveRot}`;
  const cached = geometryCache.get(key);
  if (cached) return cached;

  const spec = getRotatedPartSpec(partId, effectiveRot);
  const part = spec.part;
  const gap = BRICK_CLEARANCE_MM;
  const H = LAYER_HEIGHT_MM;
  const parts: THREE.BufferGeometry[] = [];

  if (part.category === 'round') {
    const cx = spec.width * STUD_PITCH_MM * 0.5;
    const cz = spec.depth * STUD_PITCH_MM * 0.5;
    const r = Math.min(spec.width, spec.depth) * STUD_PITCH_MM * 0.5 - gap;
    appendHollowRoundBody(parts, cx, cz, r, H, TOP_CAP_MM, spec.width >= 2 && spec.depth >= 2);
  } else if (part.category === 'corner') {
    appendHollowLCornerBody(parts, spec.cells, gap, H, TOP_CAP_MM);
  } else if (part.category === 'slope' && spec.slopeDownDir) {
    const minX = gap;
    const maxX = spec.width * STUD_PITCH_MM - gap;
    const minZ = gap;
    const maxZ = spec.depth * STUD_PITCH_MM - gap;
    // High half (with studs) hollow body + sloped half wedge
    const dir = spec.slopeDownDir;
    const midX = (minX + maxX) * 0.5;
    const midZ = (minZ + maxZ) * 0.5;
    const is2x2 = spec.width === 2 && spec.depth === 2;

    if (Math.abs(dir.x) > 0) {
      // Split along X
      const highX0 = dir.x > 0 ? minX : midX;
      const highX1 = dir.x > 0 ? midX : maxX;
      const lowX0 = dir.x > 0 ? midX : minX;
      const lowX1 = dir.x > 0 ? maxX : midX;
      appendHollowHighSlopeHalf(parts, highX0, highX1, minZ, maxZ, H, TOP_CAP_MM, dir, is2x2);
      parts.push(makeSlopeGeometry(lowX0, lowX1, minZ, maxZ, dir));
    } else {
      // Split along Z
      const highZ0 = dir.z > 0 ? minZ : midZ;
      const highZ1 = dir.z > 0 ? midZ : maxZ;
      const lowZ0 = dir.z > 0 ? midZ : minZ;
      const lowZ1 = dir.z > 0 ? maxZ : midZ;
      appendHollowHighSlopeHalf(parts, minX, maxX, highZ0, highZ1, H, TOP_CAP_MM, dir, is2x2);
      parts.push(makeSlopeGeometry(minX, maxX, lowZ0, lowZ1, dir));
    }
  } else {
    // Rectangular brick, flat tile, or nikoichi
    const isFlat = part.category === 'flat';
    const bodyH = isFlat ? H * 0.52 : H;
    const capThickness = isFlat ? FLAT_CAP_MM : TOP_CAP_MM;
    appendHollowRectBody(
      parts,
      gap,
      spec.width * STUD_PITCH_MM - gap,
      gap,
      spec.depth * STUD_PITCH_MM - gap,
      bodyH,
      capThickness,
      spec.width,
      spec.depth
    );
  }

  // Add studs
  if (part.hasCenteredHalfStud) {
    // Single stud centered between the 2 cells of 1x2 nikoichi
    parts.push(
      makeStudAt(spec.width * STUD_PITCH_MM * 0.5, H, spec.depth * STUD_PITCH_MM * 0.5)
    );
  } else {
    for (const s of spec.studCells) {
      parts.push(
        makeStudAt(
          (s.dx + 0.5) * STUD_PITCH_MM,
          H,
          (s.dz + 0.5) * STUD_PITCH_MM
        )
      );
    }
  }

  const merged = mergeBufferGeometries(parts);
  geometryCache.set(key, merged);
  return merged;
}

/**
 * Draws a crisp 2D isometric-style part icon on a CanvasRenderingContext2D
 * (used in BOM, Catalog Modal, and Video Export HUD).
 */
export function drawPartBadge(
  ctx: CanvasRenderingContext2D,
  partId: string,
  colorHex: string,
  translucent: boolean,
  x: number,
  y: number,
  size: number
) {
  ctx.save();
  ctx.translate(x, y);

  // Baseplate badge special icon
  if (partId === 'bp10x10' || partId === 'bp20x20') {
    ctx.fillStyle = colorHex;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.5;
    ctx.fillRect(size * 0.12, size * 0.52, size * 0.76, size * 0.18);
    ctx.strokeRect(size * 0.12, size * 0.52, size * 0.76, size * 0.18);
    ctx.fillStyle = '#cbd5e1';
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(size * (0.18 + i * 0.18), size * 0.44, size * 0.1, size * 0.08);
    }
    ctx.restore();
    return;
  }

  const part = getPartById(partId);
  const w = Math.min(4, part.width);
  const d = Math.min(2, part.depth);

  // Isometric projection helpers
  const tileW = size * (0.42 / Math.max(w, d, 2));
  const tileH = tileW * 0.52;
  const blockH = part.category === 'flat' ? tileW * 0.45 : tileW * 0.92;
  const cx = size * 0.5;
  const cy = size * 0.62;

  const iso = (gx: number, gy: number, gz: number): [number, number] => [
    cx + (gx - gz) * tileW * 0.95,
    cy + (gx + gz) * tileH * 0.85 - gy * blockH,
  ];

  const ox = -w * 0.5;
  const oz = -d * 0.5;

  if (translucent) {
    ctx.globalAlpha = 0.72;
  }

  // Shade helper
  const adjustHex = (hex: string, factor: number): string => {
    const clean = hex.replace('#', '');
    const r = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
    const g = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
    const b = Math.min(255, Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
    return `rgb(${r},${g},${b})`;
  };

  const drawFace = (pts: Array<[number, number]>, fill: string) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
  };

  if (part.category === 'round') {
    const rx = size * 0.28;
    const ry = size * 0.14;
    const topY = size * 0.38;
    const botY = size * 0.68;

    ctx.fillStyle = adjustHex(colorHex, 0.82);
    ctx.beginPath();
    ctx.ellipse(cx, botY, rx, ry, 0, 0, Math.PI);
    ctx.lineTo(cx - rx, topY);
    ctx.ellipse(cx, topY, rx, ry, 0, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(15,23,42,0.5)';
    ctx.stroke();

    ctx.fillStyle = colorHex;
    ctx.beginPath();
    ctx.ellipse(cx, topY, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Stud
    ctx.fillStyle = adjustHex(colorHex, 1.08);
    ctx.beginPath();
    ctx.ellipse(cx, topY - size * 0.08, rx * 0.5, ry * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Draw main prism (or sloped top for slopes)
  const p100 = iso(ox + w, 0, oz);
  const p101 = iso(ox + w, 0, oz + d);
  const p001 = iso(ox, 0, oz + d);

  const p010 = iso(ox, 1, oz);
  const p110 = iso(ox + w, part.category === 'slope' ? 0.2 : 1, oz);
  const p111 = iso(ox + w, part.category === 'slope' ? 0.2 : 1, oz + d);
  const p011 = iso(ox, 1, oz + d);

  // Left-front (+Z)
  drawFace([p001, p101, p111, p011], adjustHex(colorHex, 0.88));
  // Right-front (+X)
  drawFace([p101, p100, p110, p111], adjustHex(colorHex, 0.7));
  // Top (+Y)
  drawFace([p010, p110, p111, p011], colorHex);

  // Stud dots on top
  const studPositions: Array<[number, number]> = [];
  if (part.hasCenteredHalfStud) {
    studPositions.push([ox + w * 0.5, oz + d * 0.5]);
  } else {
    const studW = part.category === 'slope' ? 1 : w;
    for (let sx = 0; sx < studW; sx++) {
      for (let sz = 0; sz < d; sz++) {
        studPositions.push([ox + sx + 0.5, oz + sz + 0.5]);
      }
    }
  }

  for (const [sx, sz] of studPositions) {
    const [ptx, pty] = iso(sx, 1, sz);
    const sr = tileW * 0.34;
    ctx.fillStyle = adjustHex(colorHex, 1.07);
    ctx.beginPath();
    ctx.ellipse(ptx, pty - blockH * 0.14, sr, sr * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }

  ctx.restore();
}
