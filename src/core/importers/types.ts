export interface MaterialSlot {
  slotIndex: number;
  name: string;
  nameEn?: string;
  colorHex: string;
  materialType?: string;
}

export interface ImportedMeshData {
  name: string;
  nameEn?: string;
  sourceFormat: 'stl' | '3mf' | 'sample';
  /** Flat array [x0, y0, z0, x1, y1, z1, ...], 9 floats per triangle (non-indexed), Y-up in mm */
  positions: Float32Array;
  /** Per-triangle slot index into materialSlots (1 entry per triangle) */
  triangleSlotIndices: Uint16Array;
  /** Material / filament slots */
  materialSlots: MaterialSlot[];
  /** Bounding box dimensions in mm after Z-up -> Y-up normalization */
  bounds: {
    min: [number, number, number];
    max: [number, number, number];
    size: [number, number, number];
  };
  /** Optional parser diagnostics (e.g., paint_color subdivision count, filament info) */
  metadataNotes: string[];
  metadataNotesEn?: string[];
}

export interface CropBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface ModelEditState {
  targetStuds: number;
  scalePercent: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  flipX: boolean;
  flipY: boolean;
  flipZ: boolean;
  autoGround: boolean;
  crop: CropBounds;
  simplifyLevel: 0 | 1 | 2 | 3;
  defaultColorHex: string;
  slotColorOverrides: Record<number, string>;
}

export function createDefaultModelEditState(defaultColorHex = '#D7282F'): ModelEditState {
  return {
    targetStuds: 18,
    scalePercent: 100,
    scaleX: 1,
    scaleY: 1,
    scaleZ: 1,
    rotX: 0,
    rotY: 0,
    rotZ: 0,
    flipX: false,
    flipY: false,
    flipZ: false,
    autoGround: true,
    crop: {
      minX: 0,
      maxX: 1,
      minY: 0,
      maxY: 1,
      minZ: 0,
      maxZ: 1,
    },
    simplifyLevel: 0,
    defaultColorHex,
    slotColorOverrides: {},
  };
}
