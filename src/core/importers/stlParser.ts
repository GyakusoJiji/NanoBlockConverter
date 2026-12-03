import { ImportedMeshData, MaterialSlot } from './types';
import { rgbToHex } from '../nanoblock/colors';

/**
 * Normalizes a Y-up Float32Array mesh so X/Z center = 0 and min Y = 0, returning bounds.
 */
export function normalizeMeshToOriginAndFloor(positions: Float32Array): {
  min: [number, number, number];
  max: [number, number, number];
  size: [number, number, number];
} {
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

  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const dy = minY;

  for (let i = 0; i < positions.length; i += 3) {
    positions[i] -= cx;
    positions[i + 1] -= dy;
    positions[i + 2] -= cz;
  }

  const sizeX = maxX - minX;
  const sizeY = maxY - minY;
  const sizeZ = maxZ - minZ;

  return {
    min: [-sizeX * 0.5, 0, -sizeZ * 0.5],
    max: [sizeX * 0.5, sizeY, sizeZ * 0.5],
    size: [sizeX, sizeY, sizeZ],
  };
}

function isLikelyBinaryStl(buffer: ArrayBuffer): boolean {
  if (buffer.byteLength < 84) return false;
  const view = new DataView(buffer);
  const triCount = view.getUint32(80, true);
  // Exact byte-length check prevents misidentifying binary STLs whose 80-byte header starts with "solid "
  if (84 + triCount * 50 === buffer.byteLength) {
    return true;
  }
  // Check for ASCII 'solid' header + 'facet'
  const headerLen = Math.min(256, buffer.byteLength);
  const text = new TextDecoder('ascii').decode(new Uint8Array(buffer, 0, headerLen));
  if (/^\s*solid\b/i.test(text) && /facet/i.test(text)) {
    return false;
  }
  return buffer.byteLength >= 84;
}

/**
 * Parses Binary and ASCII STL files into ImportedMeshData (converted from Z-up CAD coords to Y-up).
 * Also extracts VisCAM/Materialise Magics 15-bit per-triangle RGB attributes if present.
 */
export function parseStlBuffer(buffer: ArrayBuffer, fileName: string): ImportedMeshData {
  const baseName = fileName.replace(/\.(stl)$/i, '');
  if (isLikelyBinaryStl(buffer)) {
    return parseBinaryStl(buffer, baseName);
  }
  return parseAsciiStl(buffer, baseName);
}

function parseBinaryStl(buffer: ArrayBuffer, name: string): ImportedMeshData {
  const view = new DataView(buffer);
  const triCount = view.getUint32(80, true);
  const maxSafeCount = Math.min(triCount, Math.floor((buffer.byteLength - 84) / 50));

  // Check VisCAM/Magics header color flag ("COLOR=" in first 80 bytes)
  const headerBytes = new Uint8Array(buffer, 0, 80);
  const headerStr = new TextDecoder('ascii').decode(headerBytes);
  const hasMagicsHeader = headerStr.includes('COLOR=');

  const positions = new Float32Array(maxSafeCount * 9);
  const triangleSlotIndices = new Uint16Array(maxSafeCount);
  const colorToSlot = new Map<string, number>();
  const materialSlots: MaterialSlot[] = [
    { slotIndex: 0, name: 'デフォルト色', nameEn: 'Default Color', colorHex: '#D7282F', materialType: 'STL' },
  ];

  let hasCustomFaceColors = false;
  let offset = 84;

  for (let t = 0; t < maxSafeCount; t++) {
    // Skip 12-byte facet normal (offset .. offset+12)
    let p = offset + 12;
    const baseOut = t * 9;
    for (let v = 0; v < 3; v++) {
      const sx = view.getFloat32(p, true);
      const sy = view.getFloat32(p + 4, true);
      const sz = view.getFloat32(p + 8, true);
      p += 12;
      // Z-up (STL standard) -> Y-up (Three.js): (x, z, -y)
      positions[baseOut + v * 3] = sx;
      positions[baseOut + v * 3 + 1] = sz;
      positions[baseOut + v * 3 + 2] = -sy;
    }

    const attr = view.getUint16(offset + 48, true);
    let slotIdx = 0;
    // Bit 15 indicates valid 15-bit RGB in Materialise/VisCAM convention (unless header overrides)
    if (attr !== 0 && ((attr & 0x8000) !== 0 || hasMagicsHeader)) {
      hasCustomFaceColors = true;
      let r: number;
      let g: number;
      let b: number;
      if (hasMagicsHeader) {
        // Materialise: R(0..4), G(5..9), B(10..14)
        r = ((attr & 0x1f) / 31) * 255;
        g = (((attr >> 5) & 0x1f) / 31) * 255;
        b = (((attr >> 10) & 0x1f) / 31) * 255;
      } else {
        // VisCAM: B(0..4), G(5..9), R(10..14)
        b = ((attr & 0x1f) / 31) * 255;
        g = (((attr >> 5) & 0x1f) / 31) * 255;
        r = (((attr >> 10) & 0x1f) / 31) * 255;
      }
      const hex = rgbToHex([r, g, b]);
      const existing = colorToSlot.get(hex);
      if (existing !== undefined) {
        slotIdx = existing;
      } else if (materialSlots.length < 64) {
        slotIdx = materialSlots.length;
        colorToSlot.set(hex, slotIdx);
        materialSlots.push({
          slotIndex: slotIdx,
          name: `STL カラー ${slotIdx}`,
          nameEn: `STL Color ${slotIdx}`,
          colorHex: hex,
          materialType: 'STL-RGB',
        });
      }
    }
    triangleSlotIndices[t] = slotIdx;
    offset += 50;
  }

  const bounds = normalizeMeshToOriginAndFloor(positions);
  const notes = [`バイナリSTL読込: ${maxSafeCount.toLocaleString()} 三角形`];
  const notesEn = [`Binary STL loaded: ${maxSafeCount.toLocaleString()} triangles`];
  if (hasCustomFaceColors) {
    notes.push(`STL面カラー属性を検出 (${materialSlots.length - 1}色)`);
    notesEn.push(`Detected STL face color attributes (${materialSlots.length - 1} colors)`);
  }

  return {
    name,
    sourceFormat: 'stl',
    positions,
    triangleSlotIndices,
    materialSlots,
    bounds,
    metadataNotes: notes,
    metadataNotesEn: notesEn,
  };
}

function parseAsciiStl(buffer: ArrayBuffer, name: string): ImportedMeshData {
  const text = new TextDecoder('utf-8').decode(buffer);
  const vertexRegex = /vertex\s+([+-]?\d*\.?\d+(?:[eE][+-]?\d+)?)\s+([+-]?\d*\.?\d+(?:[eE][+-]?\d+)?)\s+([+-]?\d*\.?\d+(?:[eE][+-]?\d+)?)/g;

  const verts: number[] = [];
  let match: RegExpExecArray | null;
  while ((match = vertexRegex.exec(text)) !== null) {
    const sx = parseFloat(match[1]);
    const sy = parseFloat(match[2]);
    const sz = parseFloat(match[3]);
    // Z-up -> Y-up
    verts.push(sx, sz, -sy);
  }

  const triCount = Math.floor(verts.length / 9);
  const positions = new Float32Array(verts.slice(0, triCount * 9));
  const triangleSlotIndices = new Uint16Array(triCount);
  const bounds = normalizeMeshToOriginAndFloor(positions);

  return {
    name,
    sourceFormat: 'stl',
    positions,
    triangleSlotIndices,
    materialSlots: [
      { slotIndex: 0, name: 'デフォルト色', nameEn: 'Default Color', colorHex: '#D7282F', materialType: 'STL' },
    ],
    bounds,
    metadataNotes: [`ASCII STL読込: ${triCount.toLocaleString()} 三角形`],
    metadataNotesEn: [`ASCII STL loaded: ${triCount.toLocaleString()} triangles`],
  };
}
