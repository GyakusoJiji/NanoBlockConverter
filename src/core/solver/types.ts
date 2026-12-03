import { BaseplateOption, Rotation90 } from '../nanoblock/catalog';
import { PalettePreset } from '../nanoblock/colors';

export type SupportMode = 'clear_pillars' | 'solid_match' | 'none';
export type AssemblyGroupingMode = 'smart' | 'brick' | 'layer';
export type HollowMode = 'solid' | 'shell_2stud' | 'smart_hollow';

export interface SolverOptions {
  palettePreset: PalettePreset;
  customAllowedColorIds?: string[];
  hollowMode: HollowMode;
  simplifyStrength: 0 | 1 | 2;
  supportMode: SupportMode;
  minimizeSupports: boolean;
  baseplate: BaseplateOption;
  strictBuildability: boolean;
  internalColorBridging: boolean;
  useCornerBricks: boolean;
  useSlopes: boolean;
  useRounds: boolean;
  useFlats: boolean;
}

export function createDefaultSolverOptions(): SolverOptions {
  return {
    palettePreset: 'standard27',
    hollowMode: 'solid',
    simplifyStrength: 1,
    supportMode: 'clear_pillars',
    minimizeSupports: true,
    baseplate: 'none',
    strictBuildability: true,
    internalColorBridging: true,
    useCornerBricks: true,
    useSlopes: true,
    useRounds: true,
    useFlats: false,
  };
}

export interface VoxelGrid {
  sizeX: number;
  sizeY: number;
  sizeZ: number;
  /** Offset in mm of grid cell (0,0,0) corner */
  originMm: [number, number, number];
  /** 1 if occupied, 0 if empty */
  occupied: Uint8Array;
  /** 1 if purely interior (all 6 neighbors occupied), 0 if visible surface */
  isInterior: Uint8Array;
  /** 1 if strictly hidden inside the original solid volume before hollowing */
  origInteriorMask: Uint8Array;
  /** 1 if generated automatically as structural support pillar */
  isAutoSupport: Uint8Array;
  /** Index into colorPaletteIds (or -1 if empty) */
  colorIndex: Int16Array;
  /** Flattened [nx, ny, nz] surface normal per voxel */
  normals: Float32Array;
  /** Mapping from colorIndex to official Kawada color ID */
  paletteIds: string[];
  /** Number of auto-added support voxels */
  autoSupportVoxelCount: number;
  /** Number of interior voxels omitted by hollowing */
  hollowedVoxelCount: number;
  /** Solid snapshot before smart_hollow carving for brick-count comparison */
  solidOccupied?: Uint8Array;
  solidColorIndex?: Int16Array;
}

export interface PlacedBrick {
  id: string;
  partId: string;
  x: number;
  y: number;
  z: number;
  rotation: Rotation90;
  colorId: string;
  isAutoSupport?: boolean;
}

export interface BuildabilityIssue {
  type: 'collision' | 'floating' | 'unsupported' | 'cantilever' | 'weak_joint' | 'multiple_bases';
  severity: 'error' | 'warning';
  brickIds: string[];
  messageJa: string;
  messageEn: string;
}

export interface BuildabilityReport {
  isBuildable: boolean;
  score: number; // 0..100
  totalBricks: number;
  totalCells: number;
  collisionCount: number;
  floatingBrickIds: string[];
  unsupportedBrickIds: string[];
  unstableCantileverIds: string[];
  weakJointBrickIds: string[];
  disconnectedComponentCount: number;
  interlockingCrossSeamRatio: number; // 0..1
  baseBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  issues: BuildabilityIssue[];
}

export interface StepPartSummary {
  partId: string;
  colorId: string;
  count: number;
}

export interface AssemblyStep {
  stepNumber: number; // 1-based
  layerY: number; // -1 for baseplate, >= 0 for brick layer
  isBaseplate?: boolean;
  brickIds: string[];
  partsSummary: StepPartSummary[];
  focusPointMm: [number, number, number];
  cumulativeBricks: number;
}

export interface BomEntry {
  partId: string;
  partNameJa: string;
  partNameEn: string;
  codeName: string;
  codeNameEn?: string;
  colorId: string;
  colorNameJa: string;
  colorNameEn: string;
  colorHex: string;
  translucent: boolean;
  count: number;
  isBaseplate?: boolean;
}
