import { unzipSync } from 'fflate';
import { XMLParser } from 'fast-xml-parser';
import { ImportedMeshData, MaterialSlot } from './types';
import { normalizeMeshToOriginAndFloor } from './stlParser';

type Vec3 = [number, number, number];
type Mat4x3 = number[]; // 12 numbers in 3MF row-vector affine matrix order [m0..m11]

const IDENTITY_MAT: Mat4x3 = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];

function parseTransformAttr(attr?: string): Mat4x3 {
  if (!attr) return IDENTITY_MAT;
  const nums = attr
    .trim()
    .split(/\s+/)
    .map((s) => parseFloat(s))
    .filter((n) => !Number.isNaN(n));
  if (nums.length !== 12) return IDENTITY_MAT;
  return nums;
}

/**
 * 3MF transforms apply row-vector multiplication: [x y z 1] * M
 * Compose parent * child so point * child * parent:
 */
function multiply3mfTransforms(parent: Mat4x3, child: Mat4x3): Mat4x3 {
  // P = [p0 p1 p2; p3 p4 p5; p6 p7 p8; p9 p10 p11]
  // C = [c0 c1 c2; c3 c4 c5; c6 c7 c8; c9 c10 c11]
  // Result = C * P (row vector v * C * P)
  const out = new Array<number>(12);
  for (let row = 0; row < 3; row++) {
    const r = row * 3;
    for (let col = 0; col < 3; col++) {
      out[r + col] =
        child[r + 0] * parent[0 + col] +
        child[r + 1] * parent[3 + col] +
        child[r + 2] * parent[6 + col];
    }
  }
  for (let col = 0; col < 3; col++) {
    out[9 + col] =
      child[9] * parent[0 + col] +
      child[10] * parent[3 + col] +
      child[11] * parent[6 + col] +
      parent[9 + col];
  }
  return out;
}

function apply3mfTransform(v: Vec3, m: Mat4x3): Vec3 {
  const x = v[0] * m[0] + v[1] * m[3] + v[2] * m[6] + m[9];
  const y = v[0] * m[1] + v[1] * m[4] + v[2] * m[7] + m[10];
  const z = v[0] * m[2] + v[1] * m[5] + v[2] * m[8] + m[11];
  return [x, y, z];
}

function normalizeZipPath(path: string): string {
  return path.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();
}

function toArray<T>(val: T | T[] | undefined | null): T[] {
  if (val === undefined || val === null) return [];
  return Array.isArray(val) ? val : [val];
}

function parseColorHex(raw?: string): string | null {
  if (!raw) return null;
  const s = raw.trim();
  // #RRGGBB or #RRGGBBAA
  if (/^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(s)) {
    return s.slice(0, 7).toUpperCase();
  }
  return null;
}

interface SubTriangle {
  v0: Vec3;
  v1: Vec3;
  v2: Vec3;
  slot: number; // 0-based slot index into materialSlots
}

/**
 * Decodes Bambu Studio `paint_color` / PrusaSlicer `slic3rpe:mmu_segmentation` hex bitmask
 * into 1 or more subdivided triangles with resolved 0-based material slot indices.
 */
export function decodePaintColorSubdivision(
  hexString: string,
  v0: Vec3,
  v1: Vec3,
  v2: Vec3,
  defaultSlotIndex: number,
  maxDepth = 7
): SubTriangle[] {
  const clean = hexString.trim();
  if (!clean || !/^[0-9a-fA-F]+$/.test(clean)) {
    return [{ v0, v1, v2, slot: defaultSlotIndex }];
  }

  let cursor = clean.length - 1;
  const readNibble = (): number => {
    if (cursor < 0) return 0;
    const val = parseInt(clean[cursor], 16);
    cursor--;
    return Number.isNaN(val) ? 0 : val;
  };

  const midpoint = (a: Vec3, b: Vec3): Vec3 => [
    (a[0] + b[0]) * 0.5,
    (a[1] + b[1]) * 0.5,
    (a[2] + b[2]) * 0.5,
  ];

  const recurse = (a: Vec3, b: Vec3, c: Vec3, depth: number): SubTriangle[] => {
    if (cursor < 0 || depth > maxDepth) {
      return [{ v0: a, v1: b, v2: c, slot: defaultSlotIndex }];
    }
    const nibble = readNibble();
    const numSplit = nibble & 0b11;
    const special = (nibble >> 2) & 0b11;

    if (numSplit === 0) {
      let state = special;
      if (state === 3 && cursor >= 0) {
        const ext = readNibble();
        state = 3 + ext;
      }
      // state 0 = object default; state >= 1 = 1-based filament index (slot = state - 1)
      const resolvedSlot = state === 0 ? defaultSlotIndex : Math.max(0, state - 1);
      return [{ v0: a, v1: b, v2: c, slot: resolvedSlot }];
    }

    const verts: [Vec3, Vec3, Vec3] = [a, b, c];
    if (numSplit === 1) {
      const s = special % 3;
      const va = verts[s];
      const vb = verts[(s + 1) % 3];
      const vc = verts[(s + 2) % 3];
      const m = midpoint(va, vb);
      const t0 = recurse(va, m, vc, depth + 1);
      const t1 = recurse(m, vb, vc, depth + 1);
      return [...t0, ...t1];
    }

    if (numSplit === 2) {
      // Edge (va, vb) is unsplit ('special'); split edges (vb, vc) and (vc, va)
      const s = special % 3;
      const va = verts[s];
      const vb = verts[(s + 1) % 3];
      const vc = verts[(s + 2) % 3];
      const mbc = midpoint(vb, vc);
      const mca = midpoint(vc, va);
      const t0 = recurse(mca, mbc, vc, depth + 1);
      const t1 = recurse(va, vb, mbc, depth + 1);
      const t2 = recurse(va, mbc, mca, depth + 1);
      return [...t0, ...t1, ...t2];
    }

    // numSplit === 3: split all 3 edges (1 -> 4 subdivision)
    const m01 = midpoint(a, b);
    const m12 = midpoint(b, c);
    const m20 = midpoint(c, a);
    const t0 = recurse(a, m01, m20, depth + 1);
    const t1 = recurse(m01, b, m12, depth + 1);
    const t2 = recurse(m20, m12, c, depth + 1);
    const t3 = recurse(m01, m12, m20, depth + 1);
    return [...t0, ...t1, ...t2, ...t3];
  };

  return recurse(v0, v1, v2, 0);
}

interface ParsedObject {
  id: string;
  mesh?: {
    vertices: Vec3[];
    triangles: Array<{
      v1: number;
      v2: number;
      v3: number;
      pid?: string;
      p1?: number;
      p2?: number;
      p3?: number;
      paintColor?: string;
    }>;
    defaultPid?: string;
    defaultPindex?: number;
  };
  components: Array<{
    objectid: string;
    path?: string;
    transform: Mat4x3;
  }>;
  pid?: string;
  pindex?: number;
}

interface ParsedModelDoc {
  objects: Map<string, ParsedObject>;
  baseMaterials: Map<string, string[]>; // resource id -> colorHex[]
  colorGroups: Map<string, string[]>; // resource id -> colorHex[]
  buildItems: Array<{ objectid: string; path?: string; transform: Mat4x3 }>;
}

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  removeNSPrefix: true, // simplifies p:path / m:colorgroup / slic3rpe:mmu_segmentation
  parseAttributeValue: false,
});

function parseModelXml(xmlText: string): ParsedModelDoc {
  const parsed = xmlParser.parse(xmlText);
  const model = parsed?.model ?? {};
  const resources = model?.resources ?? {};

  const baseMaterials = new Map<string, string[]>();
  for (const bm of toArray(resources.basematerials)) {
    const id = String(bm['@_id'] ?? '');
    const cols: string[] = [];
    for (const base of toArray(bm.base)) {
      cols.push(parseColorHex(base['@_displaycolor']) ?? '#D7282F');
    }
    if (id) baseMaterials.set(id, cols);
  }

  const colorGroups = new Map<string, string[]>();
  for (const cg of toArray(resources.colorgroup)) {
    const id = String(cg['@_id'] ?? '');
    const cols: string[] = [];
    for (const c of toArray(cg.color)) {
      cols.push(parseColorHex(c['@_color']) ?? '#D7282F');
    }
    if (id) colorGroups.set(id, cols);
  }

  const objects = new Map<string, ParsedObject>();
  for (const obj of toArray(resources.object)) {
    const id = String(obj['@_id'] ?? '');
    if (!id) continue;
    const objPid = obj['@_pid'] !== undefined ? String(obj['@_pid']) : undefined;
    const objPindex = obj['@_pindex'] !== undefined ? parseInt(String(obj['@_pindex']), 10) : undefined;

    let meshData: ParsedObject['mesh'];
    if (obj.mesh) {
      const vertices: Vec3[] = [];
      for (const v of toArray(obj.mesh.vertices?.vertex)) {
        vertices.push([
          parseFloat(String(v['@_x'] ?? '0')) || 0,
          parseFloat(String(v['@_y'] ?? '0')) || 0,
          parseFloat(String(v['@_z'] ?? '0')) || 0,
        ]);
      }

      const triangles: NonNullable<ParsedObject['mesh']>['triangles'] = [];
      for (const tri of toArray(obj.mesh.triangles?.triangle)) {
        const v1 = parseInt(String(tri['@_v1'] ?? '0'), 10);
        const v2 = parseInt(String(tri['@_v2'] ?? '0'), 10);
        const v3 = parseInt(String(tri['@_v3'] ?? '0'), 10);
        const pid = tri['@_pid'] !== undefined ? String(tri['@_pid']) : undefined;
        const p1 = tri['@_p1'] !== undefined ? parseInt(String(tri['@_p1']), 10) : undefined;
        const p2 = tri['@_p2'] !== undefined ? parseInt(String(tri['@_p2']), 10) : undefined;
        const p3 = tri['@_p3'] !== undefined ? parseInt(String(tri['@_p3']), 10) : undefined;
        const paintColor =
          tri['@_paint_color'] ??
          tri['@_mmu_segmentation'] ??
          undefined;
        triangles.push({ v1, v2, v3, pid, p1, p2, p3, paintColor });
      }
      meshData = { vertices, triangles, defaultPid: objPid, defaultPindex: objPindex };
    }

    const components: ParsedObject['components'] = [];
    if (obj.components) {
      for (const comp of toArray(obj.components.component)) {
        components.push({
          objectid: String(comp['@_objectid'] ?? ''),
          path: comp['@_path'] !== undefined ? String(comp['@_path']) : undefined,
          transform: parseTransformAttr(comp['@_transform']),
        });
      }
    }

    objects.set(id, {
      id,
      mesh: meshData,
      components,
      pid: objPid,
      pindex: objPindex,
    });
  }

  const buildItems: ParsedModelDoc['buildItems'] = [];
  for (const item of toArray(model?.build?.item)) {
    buildItems.push({
      objectid: String(item['@_objectid'] ?? ''),
      path: item['@_path'] !== undefined ? String(item['@_path']) : undefined,
      transform: parseTransformAttr(item['@_transform']),
    });
  }

  return { objects, baseMaterials, colorGroups, buildItems };
}

/**
 * Parses a standard 3MF or Bambu Lab / OrcaSlicer / PrusaSlicer .3mf archive.
 */
export function parse3mfBuffer(buffer: ArrayBuffer, fileName: string): ImportedMeshData {
  const baseName = fileName.replace(/\.(3mf)$/i, '');
  const unzipped = unzipSync(new Uint8Array(buffer));

  const zipLookup = new Map<string, Uint8Array>();
  for (const [k, v] of Object.entries(unzipped)) {
    zipLookup.set(normalizeZipPath(k), v);
  }

  const readText = (path: string): string | null => {
    const bytes = zipLookup.get(normalizeZipPath(path));
    if (!bytes) return null;
    return new TextDecoder('utf-8').decode(bytes);
  };

  const notes: string[] = [];
  const notesEn: string[] = [];
  const materialSlots: MaterialSlot[] = [];
  const hexToSlotMap = new Map<string, number>();

  const ensureSlot = (
    hex: string,
    name?: string,
    materialType?: string,
    nameEn?: string
  ): number => {
    const clean = parseColorHex(hex) ?? '#D7282F';
    const existing = hexToSlotMap.get(clean);
    if (existing !== undefined) return existing;
    const idx = materialSlots.length;
    materialSlots.push({
      slotIndex: idx,
      name: name ?? `カラー ${idx + 1}`,
      nameEn: nameEn ?? `Color ${idx + 1}`,
      colorHex: clean,
      materialType: materialType ?? 'PLA',
    });
    hexToSlotMap.set(clean, idx);
    return idx;
  };

  // 1. Read Bambu Studio Metadata/project_settings.config (JSON) for filament_colour[]
  const bambuSlotIndices: number[] = [];
  const projectSettingsRaw = readText('Metadata/project_settings.config');
  if (projectSettingsRaw) {
    try {
      const cfg = JSON.parse(projectSettingsRaw);
      const colors: unknown[] = Array.isArray(cfg.filament_colour) ? cfg.filament_colour : [];
      const types: unknown[] = Array.isArray(cfg.filament_type) ? cfg.filament_type : [];
      for (let i = 0; i < colors.length; i++) {
        const hex = parseColorHex(String(colors[i] ?? ''));
        if (hex) {
          const matType = typeof types[i] === 'string' ? (types[i] as string) : 'PLA';
          // Keep exact filament slot index mapping even if two filaments share a hex color
          const slotIdx = materialSlots.length;
          materialSlots.push({
            slotIndex: slotIdx,
            name: `フィラメント ${i + 1} (${matType})`,
            nameEn: `Filament ${i + 1} (${matType})`,
            colorHex: hex,
            materialType: matType,
          });
          if (!hexToSlotMap.has(hex)) hexToSlotMap.set(hex, slotIdx);
          bambuSlotIndices.push(slotIdx);
        }
      }
      if (bambuSlotIndices.length > 0) {
        notes.push(`Bambu filament_colour 検出: ${bambuSlotIndices.length}スロット`);
        notesEn.push(`Detected Bambu filament_colour: ${bambuSlotIndices.length} slots`);
      }
    } catch {
      // Ignore malformed project_settings.config
    }
  }

  // 2. Read Bambu Studio Metadata/model_settings.config (XML) for object/part -> 1-based extruder
  const objectExtruderMap = new Map<string, number>(); // objectId or "objId:partId" -> 0-based slot
  const modelSettingsRaw = readText('Metadata/model_settings.config');
  if (modelSettingsRaw) {
    try {
      const ms = xmlParser.parse(modelSettingsRaw);
      const root = ms?.config ?? ms;
      for (const obj of toArray(root?.object)) {
        const objId = String(obj['@_id'] ?? '');
        let objExtruder = 1;
        for (const meta of toArray(obj.metadata)) {
          if (meta['@_key'] === 'extruder') {
            const parsed = parseInt(String(meta['@_value'] ?? '1'), 10);
            if (!Number.isNaN(parsed) && parsed >= 1) objExtruder = parsed;
          }
        }
        if (objId) {
          objectExtruderMap.set(objId, Math.max(0, objExtruder - 1));
        }
        for (const part of toArray(obj.part)) {
          const partId = String(part['@_id'] ?? '');
          let partExt = objExtruder;
          for (const meta of toArray(part.metadata)) {
            if (meta['@_key'] === 'extruder') {
              const parsed = parseInt(String(meta['@_value'] ?? '1'), 10);
              if (!Number.isNaN(parsed) && parsed >= 1) partExt = parsed;
            }
          }
          if (objId && partId) {
            objectExtruderMap.set(`${objId}:${partId}`, Math.max(0, partExt - 1));
          }
        }
      }
    } catch {
      // Ignore malformed model_settings.config
    }
  }

  // Ensure at least one default slot exists
  if (materialSlots.length === 0) {
    ensureSlot('#D7282F', 'デフォルト色', '3MF', 'Default Color');
  }

  // 3. Locate main 3dmodel.model file (usually 3D/3dmodel.model)
  let mainModelPath = '3D/3dmodel.model';
  if (!zipLookup.has(normalizeZipPath(mainModelPath))) {
    const found = Array.from(zipLookup.keys()).find((k) => k.endsWith('.model'));
    if (!found) {
      throw new Error('3MFファイル内に .model データが見つかりません。');
    }
    mainModelPath = found;
  }

  const parsedDocs = new Map<string, ParsedModelDoc>();
  const getDoc = (path: string): ParsedModelDoc | null => {
    const norm = normalizeZipPath(path);
    if (parsedDocs.has(norm)) return parsedDocs.get(norm)!;
    const text = readText(norm);
    if (!text) return null;
    const doc = parseModelXml(text);
    parsedDocs.set(norm, doc);
    return doc;
  };

  const mainDoc = getDoc(mainModelPath);
  if (!mainDoc) {
    throw new Error('3MFのメインモデルXMLを読み込めませんでした。');
  }

  const outPositions: number[] = [];
  const outSlots: number[] = [];
  let paintSubdivisionCount = 0;
  let paintTriangleCount = 0;

  const resolveStandardColorSlot = (
    doc: ParsedModelDoc,
    pid: string | undefined,
    pindex: number | undefined
  ): number | null => {
    if (!pid || pindex === undefined || Number.isNaN(pindex)) return null;
    const bm = doc.baseMaterials.get(pid);
    if (bm && bm[pindex]) {
      return ensureSlot(bm[pindex], `ベース色 ${pindex + 1}`, '3MF', `Base Color ${pindex + 1}`);
    }
    const cg = doc.colorGroups.get(pid);
    if (cg && cg[pindex]) {
      return ensureSlot(cg[pindex], `グループ色 ${pindex + 1}`, '3MF', `Group Color ${pindex + 1}`);
    }
    return null;
  };

  const emitObject = (
    docPath: string,
    objectId: string,
    worldTransform: Mat4x3,
    inheritedExtruderSlot: number | undefined,
    depth = 0
  ) => {
    if (depth > 16) return;
    const doc = getDoc(docPath);
    if (!doc) return;
    const obj = doc.objects.get(objectId);
    if (!obj) return;

    const myExtruder =
      objectExtruderMap.get(objectId) ??
      inheritedExtruderSlot ??
      0;

    if (obj.mesh) {
      const { vertices, triangles, defaultPid, defaultPindex } = obj.mesh;
      let objDefaultSlot = Math.min(myExtruder, materialSlots.length - 1);
      const stdObjSlot = resolveStandardColorSlot(doc, defaultPid, defaultPindex);
      if (stdObjSlot !== null) {
        objDefaultSlot = stdObjSlot;
      }

      for (const tri of triangles) {
        const rawV0 = vertices[tri.v1];
        const rawV1 = vertices[tri.v2];
        const rawV2 = vertices[tri.v3];
        if (!rawV0 || !rawV1 || !rawV2) continue;

        const w0 = apply3mfTransform(rawV0, worldTransform);
        const w1 = apply3mfTransform(rawV1, worldTransform);
        const w2 = apply3mfTransform(rawV2, worldTransform);

        // Convert Z-up (3MF standard) -> Y-up (Three.js): (x, z, -y)
        const y0: Vec3 = [w0[0], w0[2], -w0[1]];
        const y1: Vec3 = [w1[0], w1[2], -w1[1]];
        const y2: Vec3 = [w2[0], w2[2], -w2[1]];

        let triDefaultSlot = objDefaultSlot;
        const stdTriSlot = resolveStandardColorSlot(doc, tri.pid ?? defaultPid, tri.p1);
        if (stdTriSlot !== null) {
          triDefaultSlot = stdTriSlot;
        }

        if (tri.paintColor && tri.paintColor.trim() !== '') {
          paintTriangleCount++;
          const subs = decodePaintColorSubdivision(tri.paintColor, y0, y1, y2, triDefaultSlot);
          if (subs.length > 1) paintSubdivisionCount += subs.length - 1;
          for (const sub of subs) {
            const safeSlot =
              sub.slot >= 0 && sub.slot < materialSlots.length
                ? sub.slot
                : ensureSlot(
                    '#888888',
                    `フィラメント ${sub.slot + 1}`,
                    'PLA',
                    `Filament ${sub.slot + 1}`
                  );
            outPositions.push(...sub.v0, ...sub.v1, ...sub.v2);
            outSlots.push(safeSlot);
          }
        } else {
          outPositions.push(...y0, ...y1, ...y2);
          outSlots.push(triDefaultSlot);
        }
      }
    }

    for (const comp of obj.components) {
      const compPath = comp.path ?? docPath;
      const compTransform = multiply3mfTransforms(worldTransform, comp.transform);
      const compExtruder =
        objectExtruderMap.get(`${objectId}:${comp.objectid}`) ??
        objectExtruderMap.get(comp.objectid) ??
        myExtruder;
      emitObject(compPath, comp.objectid, compTransform, compExtruder, depth + 1);
    }
  };

  if (mainDoc.buildItems.length > 0) {
    for (const item of mainDoc.buildItems) {
      const targetPath = item.path ?? mainModelPath;
      emitObject(targetPath, item.objectid, item.transform, objectExtruderMap.get(item.objectid));
    }
  } else {
    // Fallback: emit all objects in main doc that have meshes
    for (const [id, obj] of mainDoc.objects.entries()) {
      if (obj.mesh) {
        emitObject(mainModelPath, id, IDENTITY_MAT, objectExtruderMap.get(id));
      }
    }
  }

  const positions = new Float32Array(outPositions);
  const triangleSlotIndices = new Uint16Array(outSlots);
  const bounds = normalizeMeshToOriginAndFloor(positions);

  notes.unshift(`3MF読込: ${triangleSlotIndices.length.toLocaleString()} 三角形`);
  notesEn.unshift(`3MF loaded: ${triangleSlotIndices.length.toLocaleString()} triangles`);
  if (paintTriangleCount > 0) {
    notes.push(
      `paint_color ペイント面: ${paintTriangleCount.toLocaleString()} 面 (細分化 +${paintSubdivisionCount.toLocaleString()} 面)`
    );
    notesEn.push(
      `paint_color painted faces: ${paintTriangleCount.toLocaleString()} (subdivided +${paintSubdivisionCount.toLocaleString()} tris)`
    );
  }

  return {
    name: baseName,
    sourceFormat: '3mf',
    positions,
    triangleSlotIndices,
    materialSlots,
    bounds,
    metadataNotes: notes,
    metadataNotesEn: notesEn,
  };
}
