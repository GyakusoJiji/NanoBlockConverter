import { TransformedMesh } from '../mesh/meshTransform';
import {
  LAYER_HEIGHT_MM,
  MAX_GRID_STUDS,
  STUD_PITCH_MM,
} from '../nanoblock/constants';
import {
  findNearestNanoColor,
  getColorsForPreset,
  hexToRgb,
} from '../nanoblock/colors';
import { SolverOptions, VoxelGrid } from './types';

/**
 * Exact Akenine-Moller Triangle-AABB overlap test.
 */
function triBoxOverlap(
  boxCenter: [number, number, number],
  halfSize: [number, number, number],
  v0: [number, number, number],
  v1: [number, number, number],
  v2: [number, number, number]
): boolean {
  const tv0x = v0[0] - boxCenter[0];
  const tv0y = v0[1] - boxCenter[1];
  const tv0z = v0[2] - boxCenter[2];

  const tv1x = v1[0] - boxCenter[0];
  const tv1y = v1[1] - boxCenter[1];
  const tv1z = v1[2] - boxCenter[2];

  const tv2x = v2[0] - boxCenter[0];
  const tv2y = v2[1] - boxCenter[1];
  const tv2z = v2[2] - boxCenter[2];

  // AABB tests on X, Y, Z
  const minX = Math.min(tv0x, tv1x, tv2x);
  const maxX = Math.max(tv0x, tv1x, tv2x);
  if (minX > halfSize[0] || maxX < -halfSize[0]) return false;

  const minY = Math.min(tv0y, tv1y, tv2y);
  const maxY = Math.max(tv0y, tv1y, tv2y);
  if (minY > halfSize[1] || maxY < -halfSize[1]) return false;

  const minZ = Math.min(tv0z, tv1z, tv2z);
  const maxZ = Math.max(tv0z, tv1z, tv2z);
  if (minZ > halfSize[2] || maxZ < -halfSize[2]) return false;

  // Edges
  const e0x = tv1x - tv0x, e0y = tv1y - tv0y, e0z = tv1z - tv0z;
  const e1x = tv2x - tv1x, e1y = tv2y - tv1y, e1z = tv2z - tv1z;
  const e2x = tv0x - tv2x, e2y = tv0y - tv2y, e2z = tv0z - tv2z;

  // Plane vs AABB test
  const nx = e0y * e1z - e0z * e1y;
  const ny = e0z * e1x - e0x * e1z;
  const nz = e0x * e1y - e0y * e1x;
  const d = -(nx * tv0x + ny * tv0y + nz * tv0z);
  const r =
    halfSize[0] * Math.abs(nx) +
    halfSize[1] * Math.abs(ny) +
    halfSize[2] * Math.abs(nz);
  if (Math.abs(d) > r) return false;

  // 9 cross-product separating axis tests
  const axisTest = (ax: number, ay: number, az: number): boolean => {
    const p0 = ax * tv0x + ay * tv0y + az * tv0z;
    const p1 = ax * tv1x + ay * tv1y + az * tv1z;
    const p2 = ax * tv2x + ay * tv2y + az * tv2z;
    const rad =
      Math.abs(ax) * halfSize[0] +
      Math.abs(ay) * halfSize[1] +
      Math.abs(az) * halfSize[2];
    return Math.min(p0, p1, p2) <= rad && Math.max(p0, p1, p2) >= -rad;
  };

  const edges = [
    [e0x, e0y, e0z],
    [e1x, e1y, e1z],
    [e2x, e2y, e2z],
  ];
  for (const [ex, ey, ez] of edges) {
    if (!axisTest(0, -ez, ey)) return false;
    if (!axisTest(ez, 0, -ex)) return false;
    if (!axisTest(-ey, ex, 0)) return false;
  }

  return true;
}

/**
 * Closest point on triangle (a, b, c) to point p, returning squared distance.
 */
function pointTriangleDistSq(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number
): number {
  const abx = bx - ax, aby = by - ay, abz = bz - az;
  const acx = cx - ax, acy = cy - ay, acz = cz - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;

  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) {
    return apx * apx + apy * apy + apz * apz;
  }

  const bpx = px - bx, bpy = py - by, bpz = pz - bz;
  const d3 = abx * bpx + aby * bpy + abz * bpz;
  const d4 = acx * bpx + acy * bpy + acz * bpz;
  if (d3 >= 0 && d4 <= d3) {
    return bpx * bpx + bpy * bpy + bpz * bpz;
  }

  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    const dx = ax + v * abx - px;
    const dy = ay + v * aby - py;
    const dz = az + v * abz - pz;
    return dx * dx + dy * dy + dz * dz;
  }

  const cpx = px - cx, cpy = py - cy, cpz = pz - cz;
  const d5 = abx * cpx + aby * cpy + abz * cpz;
  const d6 = acx * cpx + acy * cpy + acz * cpz;
  if (d6 >= 0 && d5 <= d6) {
    return cpx * cpx + cpy * cpy + cpz * cpz;
  }

  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    const dx = ax + w * acx - px;
    const dy = ay + w * acy - py;
    const dz = az + w * acz - pz;
    return dx * dx + dy * dy + dz * dz;
  }

  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    const dx = bx + w * (cx - bx) - px;
    const dy = by + w * (cy - by) - py;
    const dz = bz + w * (cz - bz) - pz;
    return dx * dx + dy * dy + dz * dz;
  }

  const denom = 1 / (va + vb + vc);
  const v = vb * denom;
  const w = vc * denom;
  const dx = ax + abx * v + acx * w - px;
  const dy = ay + aby * v + acy * w - py;
  const dz = az + abz * v + acz * w - pz;
  return dx * dx + dy * dy + dz * dz;
}

/**
 * Voxelizes a TransformedMesh into an anisotropic 4.0mm x 3.2mm x 4.0mm NanoBlock grid,
 * quantizes colors to Kawada official palette, fills interiors, optionally hollows & simplifies,
 * and adds minimal support pillars if requested.
 */
export function voxelizeMesh(
  mesh: TransformedMesh,
  options: SolverOptions
): VoxelGrid {
  const allowedColors = options.customAllowedColorIds?.length
    ? options.customAllowedColorIds
    : getColorsForPreset(options.palettePreset).map((c) => c.id);

  const paletteIds: string[] = [];
  const paletteIndexMap = new Map<string, number>();
  const registerColor = (colorId: string): number => {
    const existing = paletteIndexMap.get(colorId);
    if (existing !== undefined) return existing;
    const idx = paletteIds.length;
    paletteIds.push(colorId);
    paletteIndexMap.set(colorId, idx);
    return idx;
  };

  // Pre-quantize each material slot to its nearest Kawada color
  const slotToPaletteIdx = mesh.slotColorsHex.map((hex) => {
    const nanoColor = findNearestNanoColor(hexToRgb(hex), allowedColors);
    return registerColor(nanoColor.id);
  });
  if (slotToPaletteIdx.length === 0) {
    slotToPaletteIdx.push(registerColor('white'));
  }

  const { bounds, positions, triangleSlotIndices, triangleCount } = mesh;
  const sizeX = Math.max(1, Math.min(MAX_GRID_STUDS, Math.round(bounds.size[0] / STUD_PITCH_MM) || 1));
  const sizeY = Math.max(1, Math.min(MAX_GRID_STUDS * 2, Math.round(bounds.size[1] / LAYER_HEIGHT_MM) || 1));
  const sizeZ = Math.max(1, Math.min(MAX_GRID_STUDS, Math.round(bounds.size[2] / STUD_PITCH_MM) || 1));

  // Center X and Z tightly on the grid, anchor min Y at y = 0
  const actualScaleX = Math.max(sizeX, Math.ceil(bounds.size[0] / STUD_PITCH_MM - 0.15));
  const actualScaleY = Math.max(sizeY, Math.ceil(bounds.size[1] / LAYER_HEIGHT_MM - 0.15));
  const actualScaleZ = Math.max(sizeZ, Math.ceil(bounds.size[2] / STUD_PITCH_MM - 0.15));

  const gx = Math.min(MAX_GRID_STUDS, Math.max(1, actualScaleX));
  const gy = Math.min(MAX_GRID_STUDS * 2, Math.max(1, actualScaleY));
  const gz = Math.min(MAX_GRID_STUDS, Math.max(1, actualScaleZ));

  const midX = (bounds.min[0] + bounds.max[0]) * 0.5;
  const midZ = (bounds.min[2] + bounds.max[2]) * 0.5;
  const originX = midX - gx * STUD_PITCH_MM * 0.5;
  const originY = bounds.min[1];
  const originZ = midZ - gz * STUD_PITCH_MM * 0.5;

  const total = gx * gy * gz;
  const occupied = new Uint8Array(total);
  const surfaceMask = new Uint8Array(total);
  const isInterior = new Uint8Array(total);
  const isAutoSupport = new Uint8Array(total);
  const colorIndex = new Int16Array(total).fill(-1);
  const normals = new Float32Array(total * 3);
  const bestDistSq = new Float32Array(total).fill(Infinity);

  const idxOf = (x: number, y: number, z: number) => (y * gz + z) * gx + x;
  const halfSize: [number, number, number] = [
    STUD_PITCH_MM * 0.505,
    LAYER_HEIGHT_MM * 0.505,
    STUD_PITCH_MM * 0.505,
  ];

  // Step 1: Surface rasterization via exact Triangle-AABB overlap
  for (let t = 0; t < triangleCount; t++) {
    const b = t * 9;
    const v0: [number, number, number] = [positions[b], positions[b + 1], positions[b + 2]];
    const v1: [number, number, number] = [positions[b + 3], positions[b + 4], positions[b + 5]];
    const v2: [number, number, number] = [positions[b + 6], positions[b + 7], positions[b + 8]];

    const e1x = v1[0] - v0[0], e1y = v1[1] - v0[1], e1z = v1[2] - v0[2];
    const e2x = v2[0] - v0[0], e2y = v2[1] - v0[1], e2z = v2[2] - v0[2];
    let fnx = e1y * e2z - e1z * e2y;
    let fny = e1z * e2x - e1x * e2z;
    let fnz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(fnx, fny, fnz) || 1;
    fnx /= len;
    fny /= len;
    fnz /= len;

    const minTx = Math.min(v0[0], v1[0], v2[0]);
    const maxTx = Math.max(v0[0], v1[0], v2[0]);
    const minTy = Math.min(v0[1], v1[1], v2[1]);
    const maxTy = Math.max(v0[1], v1[1], v2[1]);
    const minTz = Math.min(v0[2], v1[2], v2[2]);
    const maxTz = Math.max(v0[2], v1[2], v2[2]);

    const ix0 = Math.max(0, Math.min(gx - 1, Math.floor((minTx - originX - 0.01) / STUD_PITCH_MM)));
    const ix1 = Math.max(0, Math.min(gx - 1, Math.floor((maxTx - originX + 0.01) / STUD_PITCH_MM)));
    const iy0 = Math.max(0, Math.min(gy - 1, Math.floor((minTy - originY - 0.01) / LAYER_HEIGHT_MM)));
    const iy1 = Math.max(0, Math.min(gy - 1, Math.floor((maxTy - originY + 0.01) / LAYER_HEIGHT_MM)));
    const iz0 = Math.max(0, Math.min(gz - 1, Math.floor((minTz - originZ - 0.01) / STUD_PITCH_MM)));
    const iz1 = Math.max(0, Math.min(gz - 1, Math.floor((maxTz - originZ + 0.01) / STUD_PITCH_MM)));

    const slotIdx = triangleSlotIndices[t] ?? 0;
    const pColIdx = slotToPaletteIdx[slotIdx] ?? slotToPaletteIdx[0];

    for (let y = iy0; y <= iy1; y++) {
      const cy = originY + (y + 0.5) * LAYER_HEIGHT_MM;
      for (let z = iz0; z <= iz1; z++) {
        const cz = originZ + (z + 0.5) * STUD_PITCH_MM;
        for (let x = ix0; x <= ix1; x++) {
          const cx = originX + (x + 0.5) * STUD_PITCH_MM;
          if (!triBoxOverlap([cx, cy, cz], halfSize, v0, v1, v2)) continue;
          const id = idxOf(x, y, z);
          occupied[id] = 1;
          surfaceMask[id] = 1;

          const dSq = pointTriangleDistSq(
            cx, cy, cz,
            v0[0], v0[1], v0[2],
            v1[0], v1[1], v1[2],
            v2[0], v2[1], v2[2]
          );
          if (dSq < bestDistSq[id]) {
            bestDistSq[id] = dSq;
            colorIndex[id] = pColIdx;
          }
          normals[id * 3] += fnx;
          normals[id * 3 + 1] += fny;
          normals[id * 3 + 2] += fnz;
        }
      }
    }
  }

  // Normalize accumulated surface normals
  for (let i = 0; i < total; i++) {
    if (!surfaceMask[i]) continue;
    const nx = normals[i * 3];
    const ny = normals[i * 3 + 1];
    const nz = normals[i * 3 + 2];
    const len = Math.hypot(nx, ny, nz);
    if (len > 1e-5) {
      normals[i * 3] = nx / len;
      normals[i * 3 + 1] = ny / len;
      normals[i * 3 + 2] = nz / len;
    }
  }

  // Step 2: Solid interior fill via 3D padded exterior flood-fill
  const px = gx + 2;
  const py = gy + 2;
  const pz = gz + 2;
  const pTotal = px * py * pz;
  const outsideVisited = new Uint8Array(pTotal);
  const queue = new Int32Array(pTotal);
  let qHead = 0;
  let qTail = 0;

  const pIdxOf = (x: number, y: number, z: number) => (y * pz + z) * px + x;
  outsideVisited[0] = 1;
  queue[qTail++] = 0;

  while (qHead < qTail) {
    const cur = queue[qHead++];
    const x = cur % px;
    const rem = Math.floor(cur / px);
    const z = rem % pz;
    const y = Math.floor(rem / pz);

    const tryPush = (nx: number, ny: number, nz: number) => {
      if (nx < 0 || nx >= px || ny < 0 || ny >= py || nz < 0 || nz >= pz) return;
      const pId = pIdxOf(nx, ny, nz);
      if (outsideVisited[pId]) return;
      const gxCoord = nx - 1;
      const gyCoord = ny - 1;
      const gzCoord = nz - 1;
      if (
        gxCoord >= 0 &&
        gxCoord < gx &&
        gyCoord >= 0 &&
        gyCoord < gy &&
        gzCoord >= 0 &&
        gzCoord < gz &&
        occupied[idxOf(gxCoord, gyCoord, gzCoord)]
      ) {
        return;
      }
      outsideVisited[pId] = 1;
      queue[qTail++] = pId;
    };

    tryPush(x + 1, y, z);
    tryPush(x - 1, y, z);
    tryPush(x, y + 1, z);
    tryPush(x, y - 1, z);
    tryPush(x, y, z + 1);
    tryPush(x, y, z - 1);
  }

  let filledInterior = 0;
  for (let y = 0; y < gy; y++) {
    for (let z = 0; z < gz; z++) {
      for (let x = 0; x < gx; x++) {
        const id = idxOf(x, y, z);
        if (!occupied[id] && !outsideVisited[pIdxOf(x + 1, y + 1, z + 1)]) {
          occupied[id] = 1;
          filledInterior++;
        }
      }
    }
  }

  // Fallback for open / non-watertight meshes where flood-fill leaked through surface gaps:
  // use column-wise Y surface bracket fill when flood-fill found zero interior despite thick bounds.
  if (filledInterior === 0 && gx >= 3 && gy >= 3 && gz >= 3) {
    for (let z = 0; z < gz; z++) {
      for (let x = 0; x < gx; x++) {
        let minYOcc = gy;
        let maxYOcc = -1;
        for (let y = 0; y < gy; y++) {
          if (surfaceMask[idxOf(x, y, z)]) {
            if (y < minYOcc) minYOcc = y;
            if (y > maxYOcc) maxYOcc = y;
          }
        }
        // Check that X and Z also have bracketing surface voxels so concave bowls aren't filled wildly
        if (maxYOcc - minYOcc >= 2) {
          for (let y = minYOcc + 1; y < maxYOcc; y++) {
            const id = idxOf(x, y, z);
            if (occupied[id]) continue;
            let hasLeft = false;
            let hasRight = false;
            for (let xx = 0; xx < x; xx++) if (surfaceMask[idxOf(xx, y, z)]) { hasLeft = true; break; }
            for (let xx = x + 1; xx < gx; xx++) if (surfaceMask[idxOf(xx, y, z)]) { hasRight = true; break; }
            let hasFront = false;
            let hasBack = false;
            for (let zz = 0; zz < z; zz++) if (surfaceMask[idxOf(x, y, zz)]) { hasFront = true; break; }
            for (let zz = z + 1; zz < gz; zz++) if (surfaceMask[idxOf(x, y, zz)]) { hasBack = true; break; }
            if (hasLeft && hasRight && hasFront && hasBack) {
              occupied[id] = 1;
            }
          }
        }
      }
    }
  }

  // Step 3: Propagate nearest surface color to interior voxels via multi-source BFS
  const colQueue = new Int32Array(total);
  let cHead = 0;
  let cTail = 0;
  for (let i = 0; i < total; i++) {
    if (surfaceMask[i] && colorIndex[i] >= 0) {
      colQueue[cTail++] = i;
    }
  }
  while (cHead < cTail) {
    const cur = colQueue[cHead++];
    const x = cur % gx;
    const rem = Math.floor(cur / gx);
    const z = rem % gz;
    const y = Math.floor(rem / gz);
    const col = colorIndex[cur];

    const spread = (nx: number, ny: number, nz: number) => {
      if (nx < 0 || nx >= gx || ny < 0 || ny >= gy || nz < 0 || nz >= gz) return;
      const nId = idxOf(nx, ny, nz);
      if (!occupied[nId] || colorIndex[nId] >= 0) return;
      colorIndex[nId] = col;
      colQueue[cTail++] = nId;
    };
    spread(x + 1, y, z);
    spread(x - 1, y, z);
    spread(x, y + 1, z);
    spread(x, y - 1, z);
    spread(x, y, z + 1);
    spread(x, y, z - 1);
  }
  for (let i = 0; i < total; i++) {
    if (occupied[i] && colorIndex[i] < 0) {
      colorIndex[i] = 0;
    }
  }

  // Step 4: Optional morphological simplification
  if (options.simplifyStrength >= 1) {
    // Remove isolated floating 1-voxel speckles (0 face neighbors)
    for (let y = 0; y < gy; y++) {
      for (let z = 0; z < gz; z++) {
        for (let x = 0; x < gx; x++) {
          const id = idxOf(x, y, z);
          if (!occupied[id]) continue;
          let neigh = 0;
          if (x > 0 && occupied[idxOf(x - 1, y, z)]) neigh++;
          if (x + 1 < gx && occupied[idxOf(x + 1, y, z)]) neigh++;
          if (y > 0 && occupied[idxOf(x, y - 1, z)]) neigh++;
          if (y + 1 < gy && occupied[idxOf(x, y + 1, z)]) neigh++;
          if (z > 0 && occupied[idxOf(x, y, z - 1)]) neigh++;
          if (z + 1 < gz && occupied[idxOf(x, y, z + 1)]) neigh++;
          if (neigh === 0) {
            occupied[id] = 0;
            colorIndex[id] = -1;
          }
        }
      }
    }
  }

  if (options.simplifyStrength >= 2) {
    // Fill 1-voxel pinholes surrounded by >= 5 solid neighbors for cleaner block runs
    const toFill: Array<{ id: number; col: number }> = [];
    for (let y = 0; y < gy; y++) {
      for (let z = 0; z < gz; z++) {
        for (let x = 0; x < gx; x++) {
          const id = idxOf(x, y, z);
          if (occupied[id]) continue;
          let neigh = 0;
          let sampleCol = 0;
          const check = (nx: number, ny: number, nz: number) => {
            if (nx >= 0 && nx < gx && ny >= 0 && ny < gy && nz >= 0 && nz < gz) {
              const nid = idxOf(nx, ny, nz);
              if (occupied[nid]) {
                neigh++;
                sampleCol = colorIndex[nid];
              }
            }
          };
          check(x - 1, y, z);
          check(x + 1, y, z);
          check(x, y - 1, z);
          check(x, y + 1, z);
          check(x, y, z - 1);
          check(x, y, z + 1);
          if (neigh >= 5) {
            toFill.push({ id, col: sampleCol });
          }
        }
      }
    }
    for (const item of toFill) {
      occupied[item.id] = 1;
      colorIndex[item.id] = item.col;
    }
  }

  // Step 5: Compute interior flags (all 6 neighbors occupied by non-support voxels)
  const updateInteriorFlags = () => {
    for (let y = 0; y < gy; y++) {
      for (let z = 0; z < gz; z++) {
        for (let x = 0; x < gx; x++) {
          const id = idxOf(x, y, z);
          if (!occupied[id] || isAutoSupport[id]) {
            isInterior[id] = 0;
            continue;
          }
          const isModel = (nx: number, ny: number, nz: number) => {
            const nid = idxOf(nx, ny, nz);
            return occupied[nid] === 1 && isAutoSupport[nid] === 0;
          };
          const inside =
            x > 0 && x + 1 < gx &&
            y > 0 && y + 1 < gy &&
            z > 0 && z + 1 < gz &&
            isModel(x - 1, y, z) &&
            isModel(x + 1, y, z) &&
            isModel(x, y - 1, z) &&
            isModel(x, y + 1, z) &&
            isModel(x, y, z - 1) &&
            isModel(x, y, z + 1);
          isInterior[id] = inside ? 1 : 0;
        }
      }
    }
  };
  updateInteriorFlags();

  // Record original hidden interior cells before any hollowing
  // (includes hidden y=0 underside cells enclosed on all 4 sides and above)
  const origInteriorMask = new Uint8Array(total);
  for (let y = 0; y < gy - 1; y++) {
    for (let z = 1; z < gz - 1; z++) {
      for (let x = 1; x < gx - 1; x++) {
        const id = idxOf(x, y, z);
        if (!occupied[id]) continue;
        const hidden =
          occupied[idxOf(x - 1, y, z)] &&
          occupied[idxOf(x + 1, y, z)] &&
          occupied[idxOf(x, y + 1, z)] &&
          occupied[idxOf(x, y, z - 1)] &&
          occupied[idxOf(x, y, z + 1)] &&
          (y === 0 || occupied[idxOf(x, y - 1, z)]);
        if (hidden) {
          origInteriorMask[id] = 1;
        }
      }
    }
  }

  // Step 6: Optional Hollowing & Piece-Saving Interior Omission
  let hollowedVoxelCount = 0;
  const solidOccupied =
    options.hollowMode === 'smart_hollow' ? new Uint8Array(occupied) : undefined;
  const solidColorIndex =
    options.hollowMode === 'smart_hollow' ? new Int16Array(colorIndex) : undefined;
  const computeAirDist = (treatFloorAsEnclosed: boolean): Int16Array => {
    const airDist = new Int16Array(total).fill(999);
    const hq = new Int32Array(total);
    let hHead = 0;
    let hTail = 0;
    for (let y = 0; y < gy; y++) {
      for (let z = 0; z < gz; z++) {
        for (let x = 0; x < gx; x++) {
          const id = idxOf(x, y, z);
          if (!occupied[id]) continue;
          const touchesAir =
            x === 0 ||
            x === gx - 1 ||
            y === gy - 1 ||
            z === 0 ||
            z === gz - 1 ||
            (!treatFloorAsEnclosed && y === 0) ||
            !occupied[idxOf(x - 1, y, z)] ||
            !occupied[idxOf(x + 1, y, z)] ||
            !occupied[idxOf(x, y + 1, z)] ||
            !occupied[idxOf(x, y, z - 1)] ||
            !occupied[idxOf(x, y, z + 1)] ||
            (y > 0 && !occupied[idxOf(x, y - 1, z)]);
          if (touchesAir) {
            airDist[id] = 1;
            hq[hTail++] = id;
          }
        }
      }
    }
    while (hHead < hTail) {
      const cur = hq[hHead++];
      const x = cur % gx;
      const rem = Math.floor(cur / gx);
      const z = rem % gz;
      const y = Math.floor(rem / gz);
      const nd = airDist[cur] + 1;
      const pushN = (nx: number, ny: number, nz: number) => {
        if (nx < 0 || nx >= gx || ny < 0 || ny >= gy || nz < 0 || nz >= gz) return;
        const nid = idxOf(nx, ny, nz);
        if (occupied[nid] && airDist[nid] > nd) {
          airDist[nid] = nd;
          hq[hTail++] = nid;
        }
      };
      pushN(x + 1, y, z);
      pushN(x - 1, y, z);
      pushN(x, y + 1, z);
      pushN(x, y - 1, z);
      pushN(x, y, z + 1);
      pushN(x, y, z - 1);
    }
    return airDist;
  };

  if (options.hollowMode === 'shell_2stud' && gx >= 5 && gy >= 5 && gz >= 5) {
    const airDist = computeAirDist(false);
    for (let y = 2; y < gy - 2; y++) {
      for (let z = 0; z < gz; z++) {
        for (let x = 0; x < gx; x++) {
          const id = idxOf(x, y, z);
          if (!occupied[id]) continue;
          const isRib = x % 6 === 0 || z % 6 === 0;
          if (airDist[id] > 2 && !isRib) {
            occupied[id] = 0;
            colorIndex[id] = -1;
            isInterior[id] = 0;
            hollowedVoxelCount++;
          }
        }
      }
    }
  } else if (options.hollowMode === 'smart_hollow' && gx >= 4 && gy >= 4 && gz >= 4) {
    const airDist = computeAirDist(true);
    const needsColorBacking = new Uint8Array(total);
    const needsStepSupport = new Uint8Array(total);

    for (let y = 0; y < gy; y++) {
      for (let z = 0; z < gz; z++) {
        for (let x = 0; x < gx; x++) {
          const id = idxOf(x, y, z);
          if (!occupied[id]) continue;

          // Protect interior backing directly behind multi-color exterior transitions
          if (airDist[id] === 2) {
            const horiz = [
              [x + 1, z],
              [x - 1, z],
              [x, z + 1],
              [x, z - 1],
            ];
            let multiColorBorder = false;
            for (const [sx, sz] of horiz) {
              if (sx < 0 || sx >= gx || sz < 0 || sz >= gz) continue;
              const sid = idxOf(sx, y, sz);
              if (!occupied[sid] || airDist[sid] !== 1) continue;
              const sCol = colorIndex[sid];
              for (const [nx, nz] of [
                [sx + 1, sz],
                [sx - 1, sz],
                [sx, sz + 1],
                [sx, sz - 1],
              ]) {
                if (nx < 0 || nx >= gx || nz < 0 || nz >= gz) continue;
                const nid = idxOf(nx, y, nz);
                if (occupied[nid] && airDist[nid] === 1 && colorIndex[nid] !== sCol) {
                  multiColorBorder = true;
                  break;
                }
              }
              if (multiColorBorder) break;
            }
            if (multiColorBorder) needsColorBacking[id] = 1;
          }

          // Protect interior voxels directly below or above exterior steps/slopes/caps
          if (origInteriorMask[id] === 1) {
            const aboveExt = y + 1 < gy && airDist[idxOf(x, y + 1, z)] === 1;
            const belowExt = y > 0 && airDist[idxOf(x, y - 1, z)] === 1;
            if (aboveExt || belowExt) {
              needsStepSupport[id] = 1;
            }
          }
        }
      }
    }

    for (let y = 1; y < gy - 1; y++) {
      for (let z = 0; z < gz; z++) {
        for (let x = 0; x < gx; x++) {
          const id = idxOf(x, y, z);
          if (
            origInteriorMask[id] === 1 &&
            airDist[id] >= 2 &&
            !needsColorBacking[id] &&
            !needsStepSupport[id]
          ) {
            occupied[id] = 0;
            colorIndex[id] = -1;
            isInterior[id] = 0;
            hollowedVoxelCount++;
          }
        }
      }
    }
  }

  // Step 7: Ensure at least one voxel touches y = 0
  let lowestY = gy;
  for (let y = 0; y < gy; y++) {
    let found = false;
    for (let z = 0; z < gz; z++) {
      for (let x = 0; x < gx; x++) {
        if (occupied[idxOf(x, y, z)]) {
          found = true;
          break;
        }
      }
      if (found) break;
    }
    if (found) {
      lowestY = y;
      break;
    }
  }
  if (lowestY > 0 && lowestY < gy) {
    for (let y = lowestY; y < gy; y++) {
      const dstY = y - lowestY;
      for (let z = 0; z < gz; z++) {
        for (let x = 0; x < gx; x++) {
          const src = idxOf(x, y, z);
          const dst = idxOf(x, dstY, z);
          occupied[dst] = occupied[src];
          colorIndex[dst] = colorIndex[src];
          isInterior[dst] = isInterior[src];
          origInteriorMask[dst] = origInteriorMask[src];
          if (solidOccupied && solidColorIndex) {
            solidOccupied[dst] = solidOccupied[src];
            solidColorIndex[dst] = solidColorIndex[src];
          }
          normals[dst * 3] = normals[src * 3];
          normals[dst * 3 + 1] = normals[src * 3 + 1];
          normals[dst * 3 + 2] = normals[src * 3 + 2];
        }
      }
    }
    for (let y = gy - lowestY; y < gy; y++) {
      for (let z = 0; z < gz; z++) {
        for (let x = 0; x < gx; x++) {
          const id = idxOf(x, y, z);
          occupied[id] = 0;
          colorIndex[id] = -1;
          isInterior[id] = 0;
          origInteriorMask[id] = 0;
          if (solidOccupied && solidColorIndex) {
            solidOccupied[id] = 0;
            solidColorIndex[id] = -1;
          }
        }
      }
    }
  }

  // Step 8: Voxel-level Buildability Pre-Repair (eliminate floating overhang islands & excess cantilevers)
  let autoSupportVoxelCount = 0;
  if (options.supportMode !== 'none') {
    const minimizeSupports = options.minimizeSupports !== false;
    const clearColorIdx =
      options.supportMode === 'clear_pillars' ? registerColor('clear') : -1;

    const placeSupportVoxel = (vx: number, vy: number, vz: number, fallbackCol: number) => {
      const sid = idxOf(vx, vy, vz);
      if (occupied[sid]) return;
      const internalCavityPost =
        options.hollowMode === 'smart_hollow' && origInteriorMask[sid] === 1;
      occupied[sid] = 1;
      if (internalCavityPost) {
        isAutoSupport[sid] = 0;
        isInterior[sid] = 1;
        colorIndex[sid] = fallbackCol;
      } else {
        isAutoSupport[sid] = 1;
        isInterior[sid] = 0;
        colorIndex[sid] = clearColorIdx >= 0 ? clearColorIdx : fallbackCol;
        if (solidOccupied && solidColorIndex && !solidOccupied[sid]) {
          solidOccupied[sid] = 1;
          solidColorIndex[sid] = colorIndex[sid];
        }
        autoSupportVoxelCount++;
      }
    };

    const dropSupportFrom = (sx: number, startY: number, sz: number, fallbackCol: number) => {
      for (let pyIdx = startY - 1; pyIdx >= 0; pyIdx--) {
        const sid = idxOf(sx, pyIdx, sz);
        if (occupied[sid]) break;
        placeSupportVoxel(sx, pyIdx, sz, fallbackCol);
      }
    };

    const measureDropCost = (sx: number, startY: number, sz: number) => {
      let externalClearCount = 0;
      let totalDrop = 0;
      let hitModel = false;
      for (let pyIdx = startY - 1; pyIdx >= 0; pyIdx--) {
        const sid = idxOf(sx, pyIdx, sz);
        if (occupied[sid]) {
          if (isAutoSupport[sid] === 0) hitModel = true;
          break;
        }
        totalDrop++;
        const internalCavityPost =
          options.hollowMode === 'smart_hollow' && origInteriorMask[sid] === 1;
        if (!internalCavityPost) externalClearCount++;
      }
      return { externalClearCount, totalDrop, hitModel };
    };

    const findShortBracketSupport = (
      sx: number,
      startY: number,
      sz: number
    ): { cells: Array<[number, number, number]>; brickCost: number; len: number; onModel: boolean } | null => {
      const py = startY - 1;
      if (py < 1) return null;
      if (occupied[idxOf(sx, py, sz)]) return null;

      const dirs: Array<[number, number]> = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];

      // Try 1x2 bracket first (lands 1 stud away on py-1)
      let best2: { cells: Array<[number, number, number]>; onModel: boolean } | null = null;
      for (const [dx, dz] of dirs) {
        const nx = sx + dx;
        const nz = sz + dz;
        if (nx < 0 || nx >= gx || nz < 0 || nz >= gz) continue;
        if (occupied[idxOf(nx, py, nz)]) continue;
        const anchorId = idxOf(nx, py - 1, nz);
        if (!occupied[anchorId]) continue;
        const onModel = isAutoSupport[anchorId] === 0;
        if (!best2 || (onModel && !best2.onModel)) {
          best2 = {
            cells: [
              [sx, py, sz],
              [nx, py, nz],
            ],
            onModel,
          };
          if (onModel) break;
        }
      }
      if (best2) {
        return { cells: best2.cells, brickCost: 1, len: 2, onModel: best2.onModel };
      }

      // Try 1x4 bracket (offsets 0..3 empty at py, offsets 2 & 3 supported at py-1)
      let best4: { cells: Array<[number, number, number]>; onModel: boolean } | null = null;
      for (const [dx, dz] of dirs) {
        const ex = sx + dx * 3;
        const ez = sz + dz * 3;
        if (ex < 0 || ex >= gx || ez < 0 || ez >= gz) continue;
        const cells: Array<[number, number, number]> = [];
        let emptyOk = true;
        for (let k = 0; k < 4; k++) {
          const cx = sx + dx * k;
          const cz = sz + dz * k;
          if (occupied[idxOf(cx, py, cz)]) {
            emptyOk = false;
            break;
          }
          cells.push([cx, py, cz]);
        }
        if (!emptyOk) continue;
        const a2 = idxOf(sx + dx * 2, py - 1, sz + dz * 2);
        const a3 = idxOf(sx + dx * 3, py - 1, sz + dz * 3);
        if (!occupied[a2] || !occupied[a3]) continue;
        const onModel = isAutoSupport[a2] === 0 || isAutoSupport[a3] === 0;
        if (!best4 || (onModel && !best4.onModel)) {
          best4 = { cells, onModel };
          if (onModel) break;
        }
      }
      if (best4) {
        return { cells: best4.cells, brickCost: 1, len: 4, onModel: best4.onModel };
      }

      return null;
    };

    const effectiveSupportCost = (sx: number, startY: number, sz: number) => {
      const drop = measureDropCost(sx, startY, sz);
      if (drop.externalClearCount >= 3) {
        const bracket = findShortBracketSupport(sx, startY, sz);
        if (bracket) {
          if (bracket.len === 2 && drop.externalClearCount >= 3) {
            return { brickCost: 1, totalDrop: drop.totalDrop, bracket };
          }
          if (bracket.len === 4 && drop.externalClearCount >= 5) {
            return { brickCost: 1, totalDrop: drop.totalDrop, bracket };
          }
        }
      }
      return { brickCost: drop.externalClearCount, totalDrop: drop.totalDrop, bracket: null };
    };

    const placeMinimalSupportFrom = (sx: number, startY: number, sz: number, fallbackCol: number) => {
      if (!minimizeSupports) {
        dropSupportFrom(sx, startY, sz, fallbackCol);
        return;
      }
      const plan = effectiveSupportCost(sx, startY, sz);
      if (plan.bracket) {
        for (const [bx, by, bz] of plan.bracket.cells) {
          placeSupportVoxel(bx, by, bz, fallbackCol);
        }
        return;
      }
      dropSupportFrom(sx, startY, sz, fallbackCol);
    };

    // Scan bottom-up so pillars inserted on upper layers naturally rest on lower layers
    for (let y = 1; y < gy; y++) {
      const visited = new Uint8Array(gx * gz);
      const layerIdx = (x: number, z: number) => z * gx + x;

      for (let z = 0; z < gz; z++) {
        for (let x = 0; x < gx; x++) {
          const id = idxOf(x, y, z);
          if (!occupied[id] || visited[layerIdx(x, z)]) continue;

          // Collect 4-connected component in layer y
          const comp: Array<{ x: number; z: number; supported: boolean }> = [];
          const q: Array<{ x: number; z: number }> = [{ x, z }];
          visited[layerIdx(x, z)] = 1;

          while (q.length > 0) {
            const cur = q.pop()!;
            const hasBelow = occupied[idxOf(cur.x, y - 1, cur.z)] === 1;
            comp.push({ x: cur.x, z: cur.z, supported: hasBelow });

            const tryN = (nx: number, nz: number) => {
              if (nx < 0 || nx >= gx || nz < 0 || nz >= gz) return;
              if (visited[layerIdx(nx, nz)]) return;
              if (!occupied[idxOf(nx, y, nz)]) return;
              visited[layerIdx(nx, nz)] = 1;
              q.push({ x: nx, z: nz });
            };
            tryN(cur.x + 1, cur.z);
            tryN(cur.x - 1, cur.z);
            tryN(cur.x, cur.z + 1);
            tryN(cur.x, cur.z - 1);
          }

          const spreadBfsFrom = (
            distMap: Int16Array,
            seeds: Array<{ x: number; z: number }>,
            resetSeeds: boolean
          ) => {
            const bq: Array<{ x: number; z: number }> = [];
            for (const s of seeds) {
              if (resetSeeds || distMap[layerIdx(s.x, s.z)] > 0) {
                distMap[layerIdx(s.x, s.z)] = 0;
                bq.push({ x: s.x, z: s.z });
              }
            }
            let head = 0;
            while (head < bq.length) {
              const cur = bq[head++];
              const d = distMap[layerIdx(cur.x, cur.z)];
              const tryStep = (nx: number, nz: number) => {
                if (nx < 0 || nx >= gx || nz < 0 || nz >= gz) return;
                if (!occupied[idxOf(nx, y, nz)]) return;
                const li = layerIdx(nx, nz);
                if (distMap[li] > d + 1) {
                  distMap[li] = d + 1;
                  bq.push({ x: nx, z: nz });
                }
              };
              tryStep(cur.x + 1, cur.z);
              tryStep(cur.x - 1, cur.z);
              tryStep(cur.x, cur.z + 1);
              tryStep(cur.x, cur.z - 1);
            }
          };

          const isDirectlyBrickBridgeable = (
            cx: number,
            cz: number,
            distMap: Int16Array
          ): boolean => {
            if (distMap[layerIdx(cx, cz)] <= 2) return true;
            const srcId = idxOf(cx, y, cz);
            const srcCol = colorIndex[srcId];
            const srcInterior = isInterior[srcId] === 1;
            for (const [dx, dz] of [
              [1, 0],
              [-1, 0],
              [0, 1],
              [0, -1],
            ]) {
              for (let step = 1; step <= 4; step++) {
                const nx = cx + dx * step;
                const nz = cz + dz * step;
                if (nx < 0 || nx >= gx || nz < 0 || nz >= gz) break;
                const nid = idxOf(nx, y, nz);
                if (!occupied[nid] || isAutoSupport[nid] === 1) break;
                const colMatch =
                  colorIndex[nid] === srcCol ||
                  (options.internalColorBridging && (isInterior[nid] === 1 || srcInterior));
                if (!colMatch) break;
                if (distMap[layerIdx(nx, nz)] === 0) return true;
              }
            }
            return false;
          };

          const supportedCells = comp.filter((c) => c.supported);
          if (supportedCells.length === 0) {
            // Completely floating overhang island at layer y!
            let cx = 0;
            let cz = 0;
            for (const c of comp) {
              cx += c.x;
              cz += c.z;
            }
            cx /= comp.length;
            cz /= comp.length;

            if (!minimizeSupports) {
              comp.sort(
                (a, b) =>
                  (a.x - cx) ** 2 + (a.z - cz) ** 2 - ((b.x - cx) ** 2 + (b.z - cz) ** 2)
              );
              const anchor = comp[0];
              dropSupportFrom(anchor.x, y, anchor.z, colorIndex[idxOf(anchor.x, y, anchor.z)]);
              if (comp.length >= 5) {
                const far = comp[comp.length - 1];
                if (Math.abs(far.x - anchor.x) + Math.abs(far.z - anchor.z) >= 2) {
                  dropSupportFrom(far.x, y, far.z, colorIndex[idxOf(far.x, y, far.z)]);
                }
              }
            } else {
              const scoredComp = comp.map((c) => {
                const cost = effectiveSupportCost(c.x, y, c.z);
                return {
                  cell: c,
                  brickCost: cost.brickCost,
                  totalDrop: cost.totalDrop,
                  distSq: (c.x - cx) ** 2 + (c.z - cz) ** 2,
                };
              });
              scoredComp.sort((a, b) => {
                if (a.brickCost !== b.brickCost) return a.brickCost - b.brickCost;
                if (a.totalDrop !== b.totalDrop) return a.totalDrop - b.totalDrop;
                return a.distSq - b.distSq;
              });

              const anchor = scoredComp[0].cell;
              placeMinimalSupportFrom(
                anchor.x,
                y,
                anchor.z,
                colorIndex[idxOf(anchor.x, y, anchor.z)]
              );

              // Only add further supports if cells cannot be directly bridged by a real brick
              const distMap = new Int16Array(gx * gz).fill(999);
              spreadBfsFrom(distMap, [anchor], true);
              while (true) {
                let bestExtra: { x: number; z: number; brickCost: number; d: number } | null = null;
                for (const sc of scoredComp) {
                  if (isDirectlyBrickBridgeable(sc.cell.x, sc.cell.z, distMap)) continue;
                  const d = distMap[layerIdx(sc.cell.x, sc.cell.z)];
                  const fresh = effectiveSupportCost(sc.cell.x, y, sc.cell.z);
                  if (
                    !bestExtra ||
                    fresh.brickCost < bestExtra.brickCost ||
                    (fresh.brickCost === bestExtra.brickCost && d > bestExtra.d)
                  ) {
                    bestExtra = { x: sc.cell.x, z: sc.cell.z, brickCost: fresh.brickCost, d };
                  }
                }
                if (!bestExtra) break;
                placeMinimalSupportFrom(
                  bestExtra.x,
                  y,
                  bestExtra.z,
                  colorIndex[idxOf(bestExtra.x, y, bestExtra.z)]
                );
                spreadBfsFrom(distMap, [{ x: bestExtra.x, z: bestExtra.z }], true);
              }
            }
          } else {
            // Check horizontal cantilever reach from supported cells inside this component
            const distMap = new Int16Array(gx * gz).fill(999);
            spreadBfsFrom(distMap, supportedCells, true);

            while (true) {
              let bestCell: { x: number; z: number; cost: number; d: number } | null = null;
              if (!minimizeSupports) {
                let maxDist = 2;
                for (const c of comp) {
                  const d = distMap[layerIdx(c.x, c.z)];
                  if (d > maxDist) {
                    maxDist = d;
                    bestCell = { x: c.x, z: c.z, cost: 0, d };
                  }
                }
              } else {
                for (const c of comp) {
                  if (isDirectlyBrickBridgeable(c.x, c.z, distMap)) continue;
                  const d = distMap[layerIdx(c.x, c.z)];
                  const est = effectiveSupportCost(c.x, y, c.z);
                  if (
                    !bestCell ||
                    est.brickCost < bestCell.cost ||
                    (est.brickCost === bestCell.cost && d > bestCell.d)
                  ) {
                    bestCell = { x: c.x, z: c.z, cost: est.brickCost, d };
                  }
                }
              }
              if (!bestCell) break;
              placeMinimalSupportFrom(
                bestCell.x,
                y,
                bestCell.z,
                colorIndex[idxOf(bestCell.x, y, bestCell.z)]
              );
              spreadBfsFrom(distMap, [{ x: bestCell.x, z: bestCell.z }], true);
            }
          }
        }
      }
    }
    updateInteriorFlags();
  }

  return {
    sizeX: gx,
    sizeY: gy,
    sizeZ: gz,
    originMm: [originX, originY, originZ],
    occupied,
    isInterior,
    origInteriorMask,
    isAutoSupport,
    colorIndex,
    normals,
    paletteIds,
    autoSupportVoxelCount,
    hollowedVoxelCount,
    solidOccupied,
    solidColorIndex,
  };
}
