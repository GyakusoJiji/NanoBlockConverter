import { describe, expect, it } from 'vitest';
import { createSampleModel, SAMPLE_MODELS } from '../importers/sampleModels';
import { createDefaultModelEditState, ImportedMeshData } from '../importers/types';
import { applyModelEdits } from '../mesh/meshTransform';
import { getBrickOccupiedCells } from '../nanoblock/catalog';
import { LAYER_HEIGHT_MM, STUD_PITCH_MM } from '../nanoblock/constants';
import { buildAssemblyPlan } from '../solver/assemblyPlanner';
import { retileSingleLayer, solveBricksFromVoxels } from '../solver/brickSolver';
import { validateBuildability } from '../solver/buildability';
import { createDefaultSolverOptions, PlacedBrick } from '../solver/types';
import { voxelizeMesh } from '../solver/voxelizer';
import { normalizeMeshToOriginAndFloor } from '../importers/stlParser';

function createBoxMesh(wx: number, hy: number, dz: number): ImportedMeshData {
  const x0 = -wx / 2, x1 = wx / 2;
  const y0 = 0, y1 = hy;
  const z0 = -dz / 2, z1 = dz / 2;
  const q = (
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz_: number
  ) => [ax, ay, az, bx, by, bz, cx, cy, cz, ax, ay, az, cx, cy, cz, dx, dy, dz_];

  const pos = new Float32Array([
    ...q(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1),
    ...q(x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0),
    ...q(x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1),
    ...q(x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0),
    ...q(x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0),
    ...q(x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1),
  ]);
  const bounds = normalizeMeshToOriginAndFloor(pos);
  return {
    name: 'Box',
    sourceFormat: 'sample',
    positions: pos,
    triangleSlotIndices: new Uint16Array(12),
    materialSlots: [{ slotIndex: 0, name: 'Red', colorHex: '#D7282F' }],
    bounds,
    metadataNotes: [],
  };
}

describe('Anisotropic Voxelizer, Solver & Buildability Guarantees', () => {
  it('uses anisotropic 4.0mm x 3.2mm x 4.0mm voxel ratio so equal physical cube becomes taller in layer count', () => {
    // Physical cube: 40mm x 40mm x 40mm -> 10 studs wide (40/4) and ~12-13 layers tall (40/3.2 = 12.5)
    const cube = createBoxMesh(40, 40, 40);
    const edit = createDefaultModelEditState('#D7282F');
    edit.targetStuds = 10; // max dim = 40mm
    const tm = applyModelEdits(cube, edit);
    const grid = voxelizeMesh(tm, createDefaultSolverOptions());

    expect(grid.sizeX).toBe(10);
    expect(grid.sizeZ).toBe(10);
    // 40 / 3.2 = 12.5 -> 12 or 13 layers (> sizeX!)
    expect(grid.sizeY).toBeGreaterThanOrEqual(12);
    expect(STUD_PITCH_MM / LAYER_HEIGHT_MM).toBeCloseTo(1.25, 4);
  });

  it('produces 100% physically buildable assemblies with valid assembly plans for all 4 sample models', () => {
    const opts = createDefaultSolverOptions();

    for (const info of SAMPLE_MODELS) {
      const sample = createSampleModel(info.id);
      const edit = createDefaultModelEditState();
      edit.targetStuds = info.defaultTargetStuds;

      const tm = applyModelEdits(sample, edit);
      const grid = voxelizeMesh(tm, opts);
      const res = solveBricksFromVoxels(grid, opts);

      expect(res.report.collisionCount).toBe(0);
      expect(res.report.floatingBrickIds).toEqual([]);
      expect(res.report.unsupportedBrickIds).toEqual([]);
      expect(res.report.disconnectedComponentCount).toBe(1);
      expect(res.report.isBuildable).toBe(true);
      expect(res.report.interlockingCrossSeamRatio).toBeGreaterThan(0.25);

      const plan = buildAssemblyPlan(res.bricks, 'smart', opts.baseplate);
      const visitedIds = new Set<string>();
      let prevY = -1;
      for (const step of plan) {
        expect(step.layerY).toBeGreaterThanOrEqual(prevY);
        prevY = step.layerY;
        for (const id of step.brickIds) {
          expect(visitedIds.has(id)).toBe(false);
          visitedIds.add(id);
        }
      }
      expect(visitedIds.size).toBe(res.bricks.length);
    }
  });

  it('catches manually introduced floating bricks and bricks placed atop studless flat tiles', () => {
    const validStack: PlacedBrick[] = [
      { id: 'b0', partId: 'b2x2', x: 0, y: 0, z: 0, rotation: 0, colorId: 'red' },
      { id: 'f1', partId: 'f2x2', x: 0, y: 1, z: 0, rotation: 0, colorId: 'blue' },
      // b2 sits on flat tile f1 -> NO studs below!
      { id: 'b2', partId: 'b2x2', x: 0, y: 2, z: 0, rotation: 0, colorId: 'white' },
      // b3 floats at y=5 completely isolated
      { id: 'b3', partId: 'b1x1', x: 5, y: 5, z: 5, rotation: 0, colorId: 'yellow' },
    ];

    const report = validateBuildability(validStack, 'none');
    expect(report.isBuildable).toBe(false);
    expect(report.unsupportedBrickIds).toContain('b2');
    expect(report.unsupportedBrickIds).toContain('b3');
    expect(report.floatingBrickIds).toContain('b2');
    expect(report.floatingBrickIds).toContain('b3');
  });

  it('retileSingleLayer merges adjacent 1x1 bricks while keeping upper layer support intact', () => {
    const bricks: PlacedBrick[] = [
      { id: 'a1', partId: 'b1x1', x: 0, y: 0, z: 0, rotation: 0, colorId: 'white' },
      { id: 'a2', partId: 'b1x1', x: 1, y: 0, z: 0, rotation: 0, colorId: 'white' },
      { id: 'top', partId: 'b1x2', x: 0, y: 1, z: 0, rotation: 0, colorId: 'red' },
    ];
    const merged = retileSingleLayer(bricks, 0, { useCornerBricks: true });
    expect(merged.length).toBe(2);
    const report = validateBuildability(merged, 'none');
    expect(report.isBuildable).toBe(true);
  });

  it('reduces brick count on solid 12x12x12 cube via shell_2stud and smart_hollow while preserving exterior and buildability', () => {
    const cube = createBoxMesh(48, 48, 48);
    const edit = createDefaultModelEditState('#D7282F');
    edit.targetStuds = 12;
    const tm = applyModelEdits(cube, edit);

    const solidOpts = { ...createDefaultSolverOptions(), hollowMode: 'solid' as const };
    const solidGrid = voxelizeMesh(tm, solidOpts);
    const solidRes = solveBricksFromVoxels(solidGrid, solidOpts);

    const shellOpts = { ...createDefaultSolverOptions(), hollowMode: 'shell_2stud' as const };
    const shellGrid = voxelizeMesh(tm, shellOpts);
    const shellRes = solveBricksFromVoxels(shellGrid, shellOpts);

    expect(shellRes.report.isBuildable).toBe(true);
    expect(shellRes.bricks.length).toBeLessThan(solidRes.bricks.length);

    const smartOpts = { ...createDefaultSolverOptions(), hollowMode: 'smart_hollow' as const };
    const smartGrid = voxelizeMesh(tm, smartOpts);
    const smartRes = solveBricksFromVoxels(smartGrid, smartOpts);

    expect(smartRes.report.isBuildable).toBe(true);
    expect(smartRes.report.collisionCount).toBe(0);
    expect(smartRes.report.floatingBrickIds).toEqual([]);
    expect(smartRes.report.unsupportedBrickIds).toEqual([]);
    expect(smartRes.report.disconnectedComponentCount).toBe(1);

    // At least 20% brick count reduction compared to solid
    expect(smartRes.bricks.length).toBeLessThanOrEqual(Math.floor(solidRes.bricks.length * 0.8));

    // Verify 100% coverage of every original exterior surface voxel (origInteriorMask === 0)
    const coveredCells = new Set<string>();
    for (const b of smartRes.bricks) {
      for (const c of getBrickOccupiedCells(b)) {
        coveredCells.add(`${c.x},${c.y},${c.z}`);
      }
    }
    const { sizeX, sizeY, sizeZ, origInteriorMask } = solidGrid;
    for (let y = 0; y < sizeY; y++) {
      for (let z = 0; z < sizeZ; z++) {
        for (let x = 0; x < sizeX; x++) {
          const id = (y * sizeZ + z) * sizeX + x;
          if (solidGrid.occupied[id] && origInteriorMask[id] === 0) {
            expect(coveredCells.has(`${x},${y},${z}`)).toBe(true);
          }
        }
      }
    }
  });

  it('reduces brick count on multi-color sample models (shiba & pagoda) with smart_hollow while preserving buildability and assembly plan', () => {
    for (const id of ['shiba', 'pagoda'] as const) {
      const sample = createSampleModel(id);
      const edit = createDefaultModelEditState();
      edit.targetStuds = id === 'shiba' ? 18 : 22;
      const tm = applyModelEdits(sample, edit);

      const solidOpts = { ...createDefaultSolverOptions(), hollowMode: 'solid' as const };
      const solidRes = solveBricksFromVoxels(voxelizeMesh(tm, solidOpts), solidOpts);

      const smartOpts = { ...createDefaultSolverOptions(), hollowMode: 'smart_hollow' as const };
      const smartRes = solveBricksFromVoxels(voxelizeMesh(tm, smartOpts), smartOpts);

      expect(smartRes.bricks.length).toBeLessThan(solidRes.bricks.length);
      expect(smartRes.report.isBuildable).toBe(true);
      expect(smartRes.report.collisionCount).toBe(0);
      expect(smartRes.report.floatingBrickIds).toEqual([]);
      expect(smartRes.report.unsupportedBrickIds).toEqual([]);
      expect(smartRes.report.disconnectedComponentCount).toBe(1);

      const plan = buildAssemblyPlan(smartRes.bricks, 'smart', smartOpts.baseplate);
      const visited = new Set<string>();
      let prevY = -1;
      for (const st of plan) {
        expect(st.layerY).toBeGreaterThanOrEqual(prevY);
        prevY = st.layerY;
        for (const bid of st.brickIds) visited.add(bid);
      }
      expect(visited.size).toBe(smartRes.bricks.length);
    }
  });
});
