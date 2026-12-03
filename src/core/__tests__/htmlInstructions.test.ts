import { describe, expect, it } from 'vitest';
import { createSampleModel } from '../importers/sampleModels';
import { createDefaultModelEditState } from '../importers/types';
import { applyModelEdits } from '../mesh/meshTransform';
import { buildAssemblyPlan } from '../solver/assemblyPlanner';
import { solveBricksFromVoxels } from '../solver/brickSolver';
import { createDefaultSolverOptions, PlacedBrick } from '../solver/types';
import { voxelizeMesh } from '../solver/voxelizer';
import { computeBom, generateHtmlInstructionsDocument } from '../export/bomExporter';
import { renderIsometricPartSvg, renderIsometricStepSvg } from '../export/isometricSvg';

describe('HTML Oblique / Isometric Instructions Renderer', () => {
  it('renders crisp isometric SVG icons for all part categories without NaN', () => {
    const partIds = ['b2x4', 'c2x2_L', 'r1x1', 'r2x2', 's1x2', 's2x2', 'f2x2', 'j1x2', 'bp10x10'];
    for (const id of partIds) {
      const svg = renderIsometricPartSvg(id, '#D7282F', id === 'r1x1', 40);
      expect(svg).toContain('<svg');
      expect(svg).not.toContain('NaN');
      expect(svg).not.toContain('undefined');
    }
  });

  it('renders multi-layer oblique step SVG with slopes, flats, clear parts, and red highlight arrows', () => {
    const bricks: PlacedBrick[] = [
      { id: 'b1', partId: 'b2x4', x: 0, y: 0, z: 0, rotation: 0, colorId: 'white' },
      { id: 'b2', partId: 'b2x2', x: 0, y: 1, z: 0, rotation: 0, colorId: 'red' },
      { id: 'b3', partId: 's1x2', x: 2, y: 1, z: 0, rotation: 0, colorId: 'clear_blue' },
      { id: 'b4', partId: 'f2x2', x: 0, y: 2, z: 0, rotation: 0, colorId: 'yellow' },
    ];

    const res = renderIsometricStepSvg({
      allBricks: bricks,
      placedBeforeIds: new Set(['b1', 'b2', 'b3']),
      currentStepBrickIds: new Set(['b4']),
      baseplate: '10x10',
      modelBounds: { minX: 0, maxX: 3, minZ: 0, maxZ: 1, maxY: 2 },
    });

    expect(res.viewAngleDeg).toBe(0);
    expect(res.svg).toContain('<svg');
    expect(res.svg).toContain('class="iso-diagram"');
    expect(res.svg).toContain('<polygon');
    expect(res.svg).toContain('<ellipse');
    expect(res.svg).toContain('#dc2626'); // active brick red perimeter
    expect(res.svg).toContain('#ef4444'); // drop-in guide arrow
    expect(res.svg).not.toContain('NaN');
  });

  it('auto-rotates isometric camera when new brick is occluded behind a tall front wall', () => {
    const bricks: PlacedBrick[] = [
      // Tall 3-layer wall across +X and +Z front edge blocking (0,0,0)
      { id: 'w1', partId: 'b1x2', x: 1, y: 0, z: 0, rotation: 1, colorId: 'light_gray' },
      { id: 'w2', partId: 'b1x2', x: 1, y: 1, z: 0, rotation: 1, colorId: 'light_gray' },
      { id: 'w3', partId: 'b1x2', x: 1, y: 2, z: 0, rotation: 1, colorId: 'light_gray' },
      { id: 'w4', partId: 'b1x2', x: 0, y: 0, z: 1, rotation: 0, colorId: 'light_gray' },
      { id: 'w5', partId: 'b1x2', x: 0, y: 1, z: 1, rotation: 0, colorId: 'light_gray' },
      { id: 'w6', partId: 'b1x2', x: 0, y: 2, z: 1, rotation: 0, colorId: 'light_gray' },
      // Target brick tucked completely behind the corner at (0, 0, 0)
      { id: 'hidden', partId: 'b1x1', x: 0, y: 0, z: 0, rotation: 0, colorId: 'red' },
    ];

    const res = renderIsometricStepSvg({
      allBricks: bricks,
      placedBeforeIds: new Set(['w1', 'w2', 'w3', 'w4', 'w5', 'w6']),
      currentStepBrickIds: new Set(['hidden']),
      baseplate: 'none',
      modelBounds: { minX: 0, maxX: 1, minZ: 0, maxZ: 1, maxY: 2 },
    });

    expect(res.viewAngleDeg).not.toBe(0);
    expect(res.svg).not.toContain('NaN');
  });

  it('generates complete standalone HTML instructions with oblique SVG views for sample models', () => {
    const opts = createDefaultSolverOptions();
    for (const id of ['shiba', 'rocket'] as const) {
      const sample = createSampleModel(id);
      const edit = createDefaultModelEditState();
      edit.targetStuds = 14;
      const tm = applyModelEdits(sample, edit);
      const grid = voxelizeMesh(tm, opts);
      const solve = solveBricksFromVoxels(grid, opts);
      const steps = buildAssemblyPlan(solve.bricks, 'smart', opts.baseplate);
      const bom = computeBom(solve.bricks, opts.baseplate);

      const html = generateHtmlInstructionsDocument(
        sample.name,
        solve.bricks,
        steps,
        bom,
        opts.baseplate
      );

      expect(html).toContain('<!doctype html>');
      expect(html).toContain('斜視図');
      expect(html).toContain('class="iso-diagram"');
      expect(html).toContain(`STEP 1 / ${steps.length}`);
      expect(html).toContain(`STEP ${steps.length} / ${steps.length}`);
      expect(html).not.toContain('NaN');
    }
  });
});
