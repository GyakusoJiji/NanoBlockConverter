import { ImportedMeshData, MaterialSlot } from './types';
import { normalizeMeshToOriginAndFloor } from './stlParser';

export type SampleModelId = 'shiba' | 'rocket' | 'pagoda' | 'heart_trophy';

export interface SampleModelInfo {
  id: SampleModelId;
  nameJa: string;
  nameEn: string;
  subtitleJa: string;
  subtitleEn: string;
  defaultTargetStuds: number;
}

export const SAMPLE_MODELS: SampleModelInfo[] = [
  {
    id: 'shiba',
    nameJa: '柴犬フィギュア',
    nameEn: 'Shiba Inu Figure',
    subtitleJa: '5色マルチカラー（キャメル・白・黒・赤首輪）',
    subtitleEn: '5-color multi-part figure (camel, white, black, red collar)',
    defaultTargetStuds: 18,
  },
  {
    id: 'rocket',
    nameJa: 'スペースロケット',
    nameEn: 'Space Rocket',
    subtitleJa: '翼＆クリア窓付き（オーバーハング補強テストに最適）',
    subtitleEn: 'Fins & clear porthole (ideal for overhang support testing)',
    defaultTargetStuds: 20,
  },
  {
    id: 'pagoda',
    nameJa: '五重塔風タワー',
    nameEn: 'Five-Story Pagoda',
    subtitleJa: '伝統建築シルエット・屋根スロープ対応',
    subtitleEn: 'Traditional tiered pagoda silhouette with sloped roofs',
    defaultTargetStuds: 22,
  },
  {
    id: 'heart_trophy',
    nameJa: 'ハートトロフィー',
    nameEn: 'Heart Trophy',
    subtitleJa: '広がり形状・リアル組立性検証向け',
    subtitleEn: 'Flared silhouette for buildability & support verification',
    defaultTargetStuds: 16,
  },
];

class MeshBuilder {
  positions: number[] = [];
  slots: number[] = [];

  addTri(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    cx: number,
    cy: number,
    cz: number,
    slot: number
  ) {
    this.positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    this.slots.push(slot);
  }

  addQuad(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    cx: number,
    cy: number,
    cz: number,
    dx: number,
    dy: number,
    dz: number,
    slot: number
  ) {
    this.addTri(ax, ay, az, bx, by, bz, cx, cy, cz, slot);
    this.addTri(ax, ay, az, cx, cy, cz, dx, dy, dz, slot);
  }

  addBox(cx: number, cy: number, cz: number, wx: number, hy: number, dz: number, slot: number) {
    const x0 = cx - wx * 0.5;
    const x1 = cx + wx * 0.5;
    const y0 = cy - hy * 0.5;
    const y1 = cy + hy * 0.5;
    const z0 = cz - dz * 0.5;
    const z1 = cz + dz * 0.5;

    // +Z front
    this.addQuad(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1, slot);
    // -Z back
    this.addQuad(x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0, slot);
    // +X right
    this.addQuad(x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1, slot);
    // -X left
    this.addQuad(x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0, slot);
    // +Y top
    this.addQuad(x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0, slot);
    // -Y bottom
    this.addQuad(x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1, slot);
  }

  addFrustum(
    cx: number,
    y0: number,
    y1: number,
    cz: number,
    rBotX: number,
    rBotZ: number,
    rTopX: number,
    rTopZ: number,
    segments: number,
    slot: number
  ) {
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      const cos0 = Math.cos(a0);
      const sin0 = Math.sin(a0);
      const cos1 = Math.cos(a1);
      const sin1 = Math.sin(a1);

      const bx0 = cx + cos0 * rBotX;
      const bz0 = cz + sin0 * rBotZ;
      const bx1 = cx + cos1 * rBotX;
      const bz1 = cz + sin1 * rBotZ;

      const tx0 = cx + cos0 * rTopX;
      const tz0 = cz + sin0 * rTopZ;
      const tx1 = cx + cos1 * rTopX;
      const tz1 = cz + sin1 * rTopZ;

      // Side
      if (rBotX > 0.001 || rTopX > 0.001) {
        this.addQuad(bx1, y0, bz1, bx0, y0, bz0, tx0, y1, tz0, tx1, y1, tz1, slot);
      }
      // Bottom cap
      if (rBotX > 0.001) {
        this.addTri(cx, y0, cz, bx0, y0, bz0, bx1, y0, bz1, slot);
      }
      // Top cap
      if (rTopX > 0.001) {
        this.addTri(cx, y1, cz, tx1, y1, tz1, tx0, y1, tz0, slot);
      }
    }
  }

  addPyramid(cx: number, y0: number, y1: number, cz: number, w0: number, d0: number, w1: number, d1: number, slot: number) {
    const x0a = cx - w0 * 0.5;
    const x0b = cx + w0 * 0.5;
    const z0a = cz - d0 * 0.5;
    const z0b = cz + d0 * 0.5;

    const x1a = cx - w1 * 0.5;
    const x1b = cx + w1 * 0.5;
    const z1a = cz - d1 * 0.5;
    const z1b = cz + d1 * 0.5;

    // 4 slanted sides
    this.addQuad(x0a, y0, z0b, x0b, y0, z0b, x1b, y1, z1b, x1a, y1, z1b, slot);
    this.addQuad(x0b, y0, z0a, x0a, y0, z0a, x1a, y1, z1a, x1b, y1, z1a, slot);
    this.addQuad(x0b, y0, z0b, x0b, y0, z0a, x1b, y1, z1a, x1b, y1, z1b, slot);
    this.addQuad(x0a, y0, z0a, x0a, y0, z0b, x1a, y1, z1b, x1a, y1, z1a, slot);
    // Bottom & Top
    this.addQuad(x0a, y0, z0a, x0b, y0, z0a, x0b, y0, z0b, x0a, y0, z0b, slot);
    if (w1 > 0.01 && d1 > 0.01) {
      this.addQuad(x1a, y1, z1b, x1b, y1, z1b, x1b, y1, z1a, x1a, y1, z1a, slot);
    }
  }

  build(
    name: string,
    nameEn: string,
    slots: MaterialSlot[],
    notes: string[],
    notesEn: string[]
  ): ImportedMeshData {
    const positions = new Float32Array(this.positions);
    const triangleSlotIndices = new Uint16Array(this.slots);
    const bounds = normalizeMeshToOriginAndFloor(positions);
    return {
      name,
      nameEn,
      sourceFormat: 'sample',
      positions,
      triangleSlotIndices,
      materialSlots: slots,
      bounds,
      metadataNotes: notes,
      metadataNotesEn: notesEn,
    };
  }
}

export function createSampleModel(id: SampleModelId): ImportedMeshData {
  if (id === 'shiba') {
    const mb = new MeshBuilder();
    const slots: MaterialSlot[] = [
      { slotIndex: 0, name: 'キャメル（毛色）', nameEn: 'Camel (Coat)', colorHex: '#C78A4B', materialType: 'PLA' },
      { slotIndex: 1, name: 'ホワイト（腹・頬）', nameEn: 'White (Belly & Cheeks)', colorHex: '#F6F7F9', materialType: 'PLA' },
      { slotIndex: 2, name: 'ブラック（目・鼻）', nameEn: 'Black (Eyes & Nose)', colorHex: '#1F2227', materialType: 'PLA' },
      { slotIndex: 3, name: 'レッド（首輪）', nameEn: 'Red (Collar)', colorHex: '#D7282F', materialType: 'PLA' },
      { slotIndex: 4, name: 'ピンク（耳・肉球）', nameEn: 'Pink (Ears & Paws)', colorHex: '#F48EB1', materialType: 'PLA' },
    ];
    // Torso
    mb.addBox(0, 14, 0, 22, 16, 28, 0);
    // White chest & belly
    mb.addBox(0, 11, 12.5, 16, 12, 5, 1);
    // Legs (4)
    mb.addBox(-7, 4, 9, 6, 8, 6, 1);
    mb.addBox(7, 4, 9, 6, 8, 6, 1);
    mb.addBox(-7, 4, -9, 6, 8, 6, 1);
    mb.addBox(7, 4, -9, 6, 8, 6, 1);
    // Red collar
    mb.addBox(0, 22.5, 9, 20, 3.6, 16, 3);
    // Head
    mb.addBox(0, 31, 10, 24, 18, 20, 0);
    // White cheeks & muzzle
    mb.addBox(0, 26.5, 19, 14, 8, 6, 1);
    mb.addBox(0, 26, 15, 24.4, 7, 10, 1);
    // Nose & Eyes
    mb.addBox(0, 28.5, 22.2, 4, 3, 2.5, 2);
    mb.addBox(-6, 33, 20.2, 3.2, 3.2, 2, 2);
    mb.addBox(6, 33, 20.2, 3.2, 3.2, 2, 2);
    // Pointed Ears
    mb.addPyramid(-8, 40, 48, 8, 7, 6, 1.5, 1.5, 0);
    mb.addPyramid(8, 40, 48, 8, 7, 6, 1.5, 1.5, 0);
    mb.addBox(-8, 42, 11.2, 3, 3.5, 1.4, 4);
    mb.addBox(8, 42, 11.2, 3, 3.5, 1.4, 4);
    // Curled Tail
    mb.addBox(0, 22, -16, 6, 12, 7, 0);
    mb.addBox(0, 27, -14, 6, 6, 8, 1);

    return mb.build(
      'サンプル: 柴犬フィギュア',
      'Sample: Shiba Inu Figure',
      slots,
      ['プリセット多色サンプル (5色)'],
      ['Preset multi-color sample (5 colors)']
    );
  }

  if (id === 'rocket') {
    const mb = new MeshBuilder();
    const slots: MaterialSlot[] = [
      { slotIndex: 0, name: 'ホワイト（機体）', nameEn: 'White (Fuselage)', colorHex: '#F6F7F9', materialType: 'PLA' },
      { slotIndex: 1, name: 'レッド（ノーズ・翼）', nameEn: 'Red (Nose & Fins)', colorHex: '#D7282F', materialType: 'PLA' },
      { slotIndex: 2, name: 'ダークグレー（ノズル）', nameEn: 'Dark Gray (Nozzle)', colorHex: '#5A606B', materialType: 'PLA' },
      { slotIndex: 3, name: 'パステルブルー（窓）', nameEn: 'Pastel Blue (Porthole)', colorHex: '#8BC5EA', materialType: 'PLA' },
    ];
    // Engine nozzles & base ring
    mb.addFrustum(0, 0, 7, 0, 9, 9, 11, 11, 16, 2);
    // Main fuselage
    mb.addFrustum(0, 7, 42, 0, 12, 12, 11, 11, 18, 0);
    // Red stripe band
    mb.addFrustum(0, 18, 22, 0, 12.2, 12.2, 12.2, 12.2, 18, 1);
    // Nose cone
    mb.addFrustum(0, 42, 58, 0, 11, 11, 0.5, 0.5, 18, 1);
    // Window frame & glass
    mb.addBox(0, 32, 11.5, 9, 9, 3, 2);
    mb.addBox(0, 32, 12.4, 6, 6, 2.5, 3);
    // 4 Swept Fins (intentional slight overhangs to demonstrate support/interlocking)
    mb.addBox(-14, 10, 0, 10, 14, 3.5, 1);
    mb.addBox(14, 10, 0, 10, 14, 3.5, 1);
    mb.addBox(0, 10, -14, 3.5, 14, 10, 1);
    mb.addBox(0, 10, 14, 3.5, 14, 10, 1);

    return mb.build(
      'サンプル: スペースロケット',
      'Sample: Space Rocket',
      slots,
      ['プリセット多色サンプル (4色)'],
      ['Preset multi-color sample (4 colors)']
    );
  }

  if (id === 'pagoda') {
    const mb = new MeshBuilder();
    const slots: MaterialSlot[] = [
      { slotIndex: 0, name: 'ダークグレー（瓦屋根）', nameEn: 'Dark Gray (Tiled Roof)', colorHex: '#5A606B', materialType: 'PLA' },
      { slotIndex: 1, name: 'レッド（柱・欄干）', nameEn: 'Red (Pillars & Railings)', colorHex: '#D7282F', materialType: 'PLA' },
      { slotIndex: 2, name: 'ホワイト（漆喰壁）', nameEn: 'White (Plaster Walls)', colorHex: '#F6F7F9', materialType: 'PLA' },
      { slotIndex: 3, name: 'クロムイエロー（相輪）', nameEn: 'Chrome Yellow (Spire)', colorHex: '#F4A61B', materialType: 'PLA' },
    ];
    // Stone base
    mb.addBox(0, 2.5, 0, 34, 5, 34, 0);
    // 4 tiers getting progressively smaller
    const tiers = [
      { y: 5, wallW: 22, roofW: 34 },
      { y: 18, wallW: 19, roofW: 29 },
      { y: 31, wallW: 16, roofW: 25 },
      { y: 44, wallW: 13, roofW: 21 },
    ];
    for (const t of tiers) {
      mb.addBox(0, t.y + 4, 0, t.wallW, 8, t.wallW, 2);
      // Red corner pillars
      const p = t.wallW * 0.5 + 0.5;
      mb.addBox(-p, t.y + 4, -p, 2.5, 8, 2.5, 1);
      mb.addBox(p, t.y + 4, -p, 2.5, 8, 2.5, 1);
      mb.addBox(-p, t.y + 4, p, 2.5, 8, 2.5, 1);
      mb.addBox(p, t.y + 4, p, 2.5, 8, 2.5, 1);
      // Sloped roof
      mb.addPyramid(0, t.y + 8, t.y + 13, 0, t.roofW, t.roofW, t.wallW * 0.88, t.wallW * 0.88, 0);
    }
    // Finial spire (Sorin)
    mb.addBox(0, 63, 0, 4, 12, 4, 3);

    return mb.build(
      'サンプル: 五重塔風タワー',
      'Sample: Five-Story Pagoda',
      slots,
      ['プリセット多色サンプル (4色)'],
      ['Preset multi-color sample (4 colors)']
    );
  }

  // heart_trophy
  const mb = new MeshBuilder();
  const slots: MaterialSlot[] = [
    { slotIndex: 0, name: 'レッド（ハート）', nameEn: 'Red (Heart)', colorHex: '#D7282F', materialType: 'PLA' },
    { slotIndex: 1, name: 'ダークグレー（台座）', nameEn: 'Dark Gray (Pedestal)', colorHex: '#5A606B', materialType: 'PLA' },
    { slotIndex: 2, name: 'クロムイエロー（プレート）', nameEn: 'Chrome Yellow (Plaque)', colorHex: '#F4A61B', materialType: 'PLA' },
  ];
  // Pedestal
  mb.addBox(0, 3, 0, 26, 6, 18, 1);
  mb.addBox(0, 3, 9.2, 14, 3.5, 1.5, 2);
  mb.addBox(0, 9, 0, 10, 6, 10, 1);
  // Heart body (stepped silhouette creating real overhangs to test auto-support!)
  mb.addBox(0, 15, 0, 12, 6, 10, 0);
  mb.addBox(0, 21, 0, 24, 7, 10, 0);
  mb.addBox(0, 28, 0, 32, 8, 10, 0);
  // Two upper lobes
  mb.addBox(-8, 35, 0, 14, 7, 10, 0);
  mb.addBox(8, 35, 0, 14, 7, 10, 0);

  return mb.build(
    'サンプル: ハートトロフィー',
    'Sample: Heart Trophy',
    slots,
    ['プリセット多色サンプル (3色)'],
    ['Preset multi-color sample (3 colors)']
  );
}
