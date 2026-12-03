import { describe, expect, it } from 'vitest';
import { computeBrickOutlineEdges } from '../render/brickSelectionOutline';

describe('Per-Brick Selection Outline Geometry', () => {
  it('merges collinear edges so rectangular bricks yield exactly 4 horizontal edges and 4 corners', () => {
    for (const [partId, rot] of [
      ['b1x1', 0],
      ['b2x4', 0],
      ['b2x4', 1],
      ['r2x2', 0],
      ['f1x4', 1],
    ] as const) {
      const outline = computeBrickOutlineEdges(partId, rot);
      expect(outline.horizontalEdges.length).toBe(4);
      expect(outline.cornerVertices.length).toBe(4);
    }
  });

  it('produces 6 perimeter edges and 6 corner vertices hugging the L shape for c2x2_L across all 4 rotations', () => {
    for (const rot of [0, 1, 2, 3] as const) {
      const outline = computeBrickOutlineEdges('c2x2_L', rot);
      expect(outline.horizontalEdges.length).toBe(6);
      expect(outline.cornerVertices.length).toBe(6);
    }
  });
});
