import { describe, expect, it } from 'vitest';
import { getBrickOccupiedCells } from '../nanoblock/catalog';
import {
  BrickClipboardData,
  duplicateBrickSmart,
  getQuickVariantPartIds,
  moveBrickWithAutoResolve,
  pasteBrickSmart,
  resolveAllCollisions,
  splitBrickTo1x1,
  updateBrickWithAutoResolve,
  upsertBrickWithAutoResolve,
} from '../solver/brickEditorOps';
import { validateBuildability } from '../solver/buildability';
import { PlacedBrick } from '../solver/types';

function cellSet(bricks: PlacedBrick[]): Set<string> {
  const s = new Set<string>();
  for (const b of bricks) {
    for (const c of getBrickOccupiedCells(b)) {
      s.add(`${c.x},${c.y},${c.z}`);
    }
  }
  return s;
}

describe('Brick Editor Operations & Automatic Interference Resolution', () => {
  it('carves and re-tiles an overlapping neighbor when expanding b1x2 -> b2x4', () => {
    const bricks: PlacedBrick[] = [
      { id: 'left', partId: 'b1x2', x: 0, y: 0, z: 0, rotation: 0, colorId: 'red' },
      { id: 'right', partId: 'b2x4', x: 2, y: 0, z: 0, rotation: 0, colorId: 'blue' },
    ];

    // Expanding 'left' from 1x2 to 2x4 occupies x=0..3, z=0..1, overlapping 'right' at x=2..3
    const res = updateBrickWithAutoResolve(
      bricks,
      'left',
      { partId: 'b2x4' },
      { autoReplace: true, useCornerBricks: true }
    )!;

    expect(res.replacedBrickCount).toBe(1);
    expect(res.generatedReplacementCount).toBe(1);
    const report = validateBuildability(res.bricks, 'none');
    expect(report.collisionCount).toBe(0);

    // Surviving portion of 'right' at x=4..5, z=0..1 becomes a single 2x2 blue brick
    const blueBricks = res.bricks.filter((b) => b.colorId === 'blue');
    expect(blueBricks.length).toBe(1);
    expect(blueBricks[0].partId).toBe('b2x2');
    expect(blueBricks[0].x).toBe(4);
    expect(blueBricks[0].z).toBe(0);
  });

  it('removes completely covered bricks when overwriting multiple 1x1 bricks with a 2x2', () => {
    const bricks: PlacedBrick[] = [
      { id: 'u1', partId: 'b1x1', x: 0, y: 0, z: 0, rotation: 0, colorId: 'white' },
      { id: 'u2', partId: 'b1x1', x: 1, y: 0, z: 0, rotation: 0, colorId: 'white' },
      { id: 'u3', partId: 'b1x1', x: 0, y: 0, z: 1, rotation: 0, colorId: 'white' },
      { id: 'u4', partId: 'b1x1', x: 1, y: 0, z: 1, rotation: 0, colorId: 'white' },
    ];

    const res = updateBrickWithAutoResolve(
      bricks,
      'u1',
      { partId: 'b2x2' },
      { autoReplace: true, useCornerBricks: true }
    )!;

    expect(res.replacedBrickCount).toBe(3);
    expect(res.removedOnlyCount).toBe(3);
    expect(res.generatedReplacementCount).toBe(0);
    expect(res.bricks.length).toBe(1);
    expect(validateBuildability(res.bricks, 'none').collisionCount).toBe(0);
  });

  it('preserves flat tile category when partially carving an overlapping flat tile', () => {
    const bricks: PlacedBrick[] = [
      { id: 'base', partId: 'b2x4', x: 0, y: 0, z: 0, rotation: 0, colorId: 'white' },
      { id: 'flat', partId: 'f2x4', x: 0, y: 1, z: 0, rotation: 0, colorId: 'yellow' },
      { id: 'top_b', partId: 'b1x1', x: 0, y: 1, z: 0, rotation: 0, colorId: 'red' },
    ];

    // Expand top_b to 2x2 on y=1, overlapping half of flat tile f2x4
    const res = updateBrickWithAutoResolve(
      bricks,
      'top_b',
      { partId: 'b2x2' },
      { autoReplace: true, useCornerBricks: true }
    )!;

    expect(validateBuildability(res.bricks, 'none').collisionCount).toBe(0);
    const yellowFlat = res.bricks.filter((b) => b.colorId === 'yellow');
    expect(yellowFlat.length).toBe(1);
    expect(yellowFlat[0].partId).toBe('f2x2');
  });

  it('auto-resolves overlap when rotating a selected brick into an adjacent brick', () => {
    const bricks: PlacedBrick[] = [
      { id: 'a', partId: 'b1x4', x: 0, y: 0, z: 0, rotation: 0, colorId: 'red' },
      { id: 'b', partId: 'b1x2', x: 0, y: 0, z: 1, rotation: 0, colorId: 'green' },
    ];

    // Rotating 'a' (1x4 at z=0) by 90° makes it 4-long along +Z (x=0, z=0..3), overlapping 'b' at (0,0,1)
    const res = updateBrickWithAutoResolve(
      bricks,
      'a',
      { rotation: 1 },
      { autoReplace: true, useCornerBricks: true }
    )!;

    expect(res.replacedBrickCount).toBe(1);
    expect(validateBuildability(res.bricks, 'none').collisionCount).toBe(0);
    const green = res.bricks.filter((b) => b.colorId === 'green');
    expect(green.length).toBe(1);
    expect(green[0].partId).toBe('b1x1');
    expect(green[0].x).toBe(1);
    expect(green[0].z).toBe(1);
  });

  it('resolves interference on the target layer when nudging a brick vertically (+Y)', () => {
    const bricks: PlacedBrick[] = [
      { id: 'ground', partId: 'b2x4', x: 0, y: 0, z: 0, rotation: 0, colorId: 'white' },
      { id: 'upper', partId: 'b2x4', x: 0, y: 1, z: 0, rotation: 0, colorId: 'blue' },
      { id: 'mover', partId: 'b2x2', x: 0, y: 0, z: 2, rotation: 0, colorId: 'red' },
    ];

    // Move 'mover' to x=0, y=1, z=0 in two steps or move up into y=1 then left
    const step1 = moveBrickWithAutoResolve(
      bricks,
      'mover',
      0,
      1,
      -2,
      { autoReplace: true, useCornerBricks: true }
    )!;

    expect(step1.replacedBrickCount).toBe(1);
    expect(validateBuildability(step1.bricks, 'none').collisionCount).toBe(0);
    const moverAfter = step1.bricks.find((b) => b.id === 'mover')!;
    expect(moverAfter.y).toBe(1);
    expect(moverAfter.z).toBe(0);
  });

  it('auto-carves neighbors when adding a new brick over occupied cells', () => {
    const bricks: PlacedBrick[] = [
      { id: 'base', partId: 'b2x4', x: 0, y: 0, z: 0, rotation: 0, colorId: 'white' },
    ];
    const res = upsertBrickWithAutoResolve(
      bricks,
      { id: 'added', partId: 'b2x2', x: 1, y: 0, z: 0, rotation: 0, colorId: 'red' },
      { autoReplace: true, useCornerBricks: true }
    );

    expect(res.replacedBrickCount).toBe(1);
    expect(validateBuildability(res.bricks, 'none').collisionCount).toBe(0);
    // Remaining white cells at x=0 and x=3 (each 1x2)
    const whites = res.bricks.filter((b) => b.colorId === 'white');
    expect(whites.length).toBe(2);
    expect(whites.every((w) => w.partId === 'b1x2')).toBe(true);
  });

  it('splits multi-cell bricks into 1x1 bricks (or f1x1 for flats) preserving exact cells & color', () => {
    const bricks: PlacedBrick[] = [
      { id: 'b', partId: 'b2x4', x: 1, y: 0, z: 2, rotation: 0, colorId: 'camel' },
      { id: 'f', partId: 'f2x2', x: 1, y: 1, z: 2, rotation: 0, colorId: 'yellow' },
    ];

    const splitB = splitBrickTo1x1(bricks, 'b')!;
    expect(splitB.pieceCount).toBe(8);
    expect(splitB.bricks.filter((x) => x.colorId === 'camel').every((x) => x.partId === 'b1x1')).toBe(true);
    expect(cellSet(splitB.bricks)).toEqual(cellSet(bricks));

    const splitF = splitBrickTo1x1(splitB.bricks, 'f')!;
    expect(splitF.pieceCount).toBe(4);
    expect(splitF.bricks.filter((x) => x.colorId === 'yellow').every((x) => x.partId === 'f1x1')).toBe(true);
    expect(cellSet(splitF.bricks)).toEqual(cellSet(bricks));
  });

  it('duplicates a brick cleanly onto an adjacent or upper free slot', () => {
    const bricks: PlacedBrick[] = [
      { id: 'b0', partId: 'b2x2', x: 0, y: 0, z: 0, rotation: 0, colorId: 'red' },
    ];
    const res = duplicateBrickSmart(bricks, 'b0', {
      autoReplace: true,
      useCornerBricks: true,
    })!;
    expect(res.bricks.length).toBe(2);
    const report = validateBuildability(res.bricks, 'none');
    expect(report.isBuildable).toBe(true);
    expect(report.collisionCount).toBe(0);
  });

  it('resolves pre-existing collisions across all layers with resolveAllCollisions', () => {
    const colliding: PlacedBrick[] = [
      { id: 'old', partId: 'b2x4', x: 0, y: 0, z: 0, rotation: 0, colorId: 'white' },
      { id: 'new', partId: 'b2x2', x: 0, y: 0, z: 0, rotation: 0, colorId: 'red' },
    ];
    expect(validateBuildability(colliding, 'none').collisionCount).toBeGreaterThan(0);

    const fixed = resolveAllCollisions(colliding, true);
    expect(fixed.resolvedCount).toBeGreaterThan(0);
    expect(validateBuildability(fixed.bricks, 'none').collisionCount).toBe(0);
    expect(fixed.bricks.some((b) => b.id === 'new' && b.colorId === 'red')).toBe(true);
  });

  it('returns related Kawada quick-swap variants for common parts', () => {
    expect(getQuickVariantPartIds('b2x2')).toEqual(['b2x2', 'c2x2_L', 'r2x2', 's2x2', 'f2x2']);
    expect(getQuickVariantPartIds('b1x2')).toEqual(['b1x2', 's1x2', 'f1x2', 'j1x2']);
  });

  it('pastes copied bricks cleanly with chaining, horizontal fallback, and auto-replace', () => {
    const bricks: PlacedBrick[] = [
      { id: 'b0', partId: 'b2x2', x: 0, y: 0, z: 0, rotation: 0, colorId: 'red' },
    ];
    const clip: BrickClipboardData = {
      partId: 'b2x2',
      colorId: 'red',
      rotation: 0,
      sourceX: 0,
      sourceY: 0,
      sourceZ: 0,
    };

    // 1st paste over b0 -> stacks at y=1
    const p1 = pasteBrickSmart(bricks, clip, { x: 0, y: 0, z: 0 }, {
      autoReplace: true,
      useCornerBricks: true,
    });
    const pasted1 = p1.bricks.find((b) => b.id === p1.targetBrickId)!;
    expect(pasted1.y).toBe(1);
    expect(validateBuildability(p1.bricks, 'none').isBuildable).toBe(true);

    // Consecutive paste anchored on pasted1 -> stacks at y=2
    const p2 = pasteBrickSmart(p1.bricks, clip, { x: pasted1.x, y: pasted1.y, z: pasted1.z }, {
      autoReplace: true,
      useCornerBricks: true,
    });
    const pasted2 = p2.bricks.find((b) => b.id === p2.targetBrickId)!;
    expect(pasted2.y).toBe(2);
    expect(validateBuildability(p2.bricks, 'none').isBuildable).toBe(true);

    // Horizontal fallback when y+1 above b0 is already occupied
    const p3 = pasteBrickSmart(p1.bricks, clip, { x: 0, y: 0, z: 0 }, {
      autoReplace: true,
      useCornerBricks: true,
    });
    const pasted3 = p3.bricks.find((b) => b.id === p3.targetBrickId)!;
    expect(pasted3.y).toBe(0);
    expect(pasted3.x).toBe(2);
    expect(validateBuildability(p3.bricks, 'none').collisionCount).toBe(0);

    // Auto-replace when all immediate neighbors & y+1 are occupied
    const crowded: PlacedBrick[] = [
      { id: 'c', partId: 'b2x2', x: 0, y: 0, z: 0, rotation: 0, colorId: 'red' },
      { id: 'top', partId: 'b2x4', x: 0, y: 1, z: 0, rotation: 0, colorId: 'blue' },
      { id: 'r', partId: 'b2x2', x: 2, y: 0, z: 0, rotation: 0, colorId: 'white' },
      { id: 'l', partId: 'b2x2', x: -2, y: 0, z: 0, rotation: 0, colorId: 'white' },
      { id: 'f', partId: 'b2x2', x: 0, y: 0, z: 2, rotation: 0, colorId: 'white' },
      { id: 'b', partId: 'b2x2', x: 0, y: 0, z: -2, rotation: 0, colorId: 'white' },
    ];
    const p4 = pasteBrickSmart(crowded, clip, { x: 0, y: 0, z: 0 }, {
      autoReplace: true,
      useCornerBricks: true,
    });
    expect(p4.replacedBrickCount).toBe(1);
    expect(validateBuildability(p4.bricks, 'none').collisionCount).toBe(0);
  });
});
