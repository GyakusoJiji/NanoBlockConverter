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
    const cyl = new THREE.CylinderGeometry(r, r, H, ROUND_RADIAL_SEGMENTS);
    cyl.translate(cx, H * 0.5, cz);
    parts.push(cyl);
  } else if (part.category === 'corner') {
    // 3 cells: build each cell with slight inset on exposed outer edges for clean L silhouette
    const cellSet = new Set(spec.cells.map((c) => `${c.dx},${c.dz}`));
    for (const c of spec.cells) {
      const x0 = c.dx * STUD_PITCH_MM + (cellSet.has(`${c.dx - 1},${c.dz}`) ? 0 : gap);
      const x1 = (c.dx + 1) * STUD_PITCH_MM - (cellSet.has(`${c.dx + 1},${c.dz}`) ? 0 : gap);
      const z0 = c.dz * STUD_PITCH_MM + (cellSet.has(`${c.dx},${c.dz - 1}`) ? 0 : gap);
      const z1 = (c.dz + 1) * STUD_PITCH_MM - (cellSet.has(`${c.dx},${c.dz + 1}`) ? 0 : gap);
      parts.push(makeBoxPart(x0, x1, 0, H, z0, z1));
    }
  } else if (part.category === 'slope' && spec.slopeDownDir) {
    const minX = gap;
    const maxX = spec.width * STUD_PITCH_MM - gap;
    const minZ = gap;
    const maxZ = spec.depth * STUD_PITCH_MM - gap;
    // High half (with studs) flat block + sloped half wedge
    const dir = spec.slopeDownDir;
    const midX = (minX + maxX) * 0.5;
    const midZ = (minZ + maxZ) * 0.5;

    if (Math.abs(dir.x) > 0) {
      // Split along X
      const highX0 = dir.x > 0 ? minX : midX;
      const highX1 = dir.x > 0 ? midX : maxX;
      const lowX0 = dir.x > 0 ? midX : minX;
      const lowX1 = dir.x > 0 ? maxX : midX;
      parts.push(makeBoxPart(highX0, highX1, 0, H, minZ, maxZ));
      parts.push(makeSlopeGeometry(lowX0, lowX1, minZ, maxZ, dir));
    } else {
      // Split along Z
      const highZ0 = dir.z > 0 ? minZ : midZ;
      const highZ1 = dir.z > 0 ? midZ : maxZ;
      const lowZ0 = dir.z > 0 ? midZ : minZ;
      const lowZ1 = dir.z > 0 ? maxZ : midZ;
      parts.push(makeBoxPart(minX, maxX, 0, H, highZ0, highZ1));
      parts.push(makeSlopeGeometry(minX, maxX, lowZ0, lowZ1, dir));
    }
  } else {
    // Rectangular brick, flat tile, or nikoichi
    const bodyH = part.category === 'flat' ? H * 0.52 : H;
    parts.push(
      makeBoxPart(
        gap,
        spec.width * STUD_PITCH_MM - gap,
        0,
        bodyH,
        gap,
        spec.depth * STUD_PITCH_MM - gap
      )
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
