import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  getRotatedPartSpec,
  getValidRotations,
  NANOBLOCK_PARTS,
} from '../nanoblock/catalog';
import {
  LAYER_HEIGHT_MM,
  STUD_PITCH_MM,
  TOTAL_BRICK_HEIGHT_MM,
} from '../nanoblock/constants';
import { getBrickGeometry } from '../render/brickGeometries';

describe('Kawada NanoBlock Hollow Underside & Double-Ridge Geometries', () => {
  it('builds finite, correctly bounded hollow geometries with recessed inner ceilings for every part and rotation', () => {
    for (const part of NANOBLOCK_PARTS) {
      for (const rot of getValidRotations(part.id)) {
        const spec = getRotatedPartSpec(part.id, rot);
        const geo = getBrickGeometry(part.id, rot);
        const pos = geo.getAttribute('position') as THREE.BufferAttribute;
        const norm = geo.getAttribute('normal') as THREE.BufferAttribute;

        expect(pos.count).toBeGreaterThan(0);
        expect(norm.count).toBe(pos.count);

        for (let i = 0; i < pos.count; i++) {
          expect(Number.isFinite(pos.getX(i))).toBe(true);
          expect(Number.isFinite(pos.getY(i))).toBe(true);
          expect(Number.isFinite(pos.getZ(i))).toBe(true);
          expect(Number.isFinite(norm.getX(i))).toBe(true);
          expect(Number.isFinite(norm.getY(i))).toBe(true);
          expect(Number.isFinite(norm.getZ(i))).toBe(true);
        }

        geo.computeBoundingBox();
        const box = geo.boundingBox!;
        expect(box.min.x).toBeGreaterThanOrEqual(0);
        expect(box.min.y).toBeCloseTo(0, 4);
        expect(box.min.z).toBeGreaterThanOrEqual(0);
        expect(box.max.x).toBeLessThanOrEqual(spec.width * STUD_PITCH_MM + 0.001);
        expect(box.max.z).toBeLessThanOrEqual(spec.depth * STUD_PITCH_MM + 0.001);

        const bodyH = part.category === 'flat' ? LAYER_HEIGHT_MM * 0.52 : LAYER_HEIGHT_MM;
        const expectedMaxY =
          part.category === 'flat' ? bodyH : TOTAL_BRICK_HEIGHT_MM;
        expect(box.max.y).toBeCloseTo(expectedMaxY, 2);

        // Verify both bottom rim (y ≈ 0) and recessed inner cavity ceiling (0.5 < y < bodyH - 0.2)
        // have downward (-Y) normals
        let hasBottomRimDown = false;
        let hasRecessedCeilingDown = false;
        for (let i = 0; i < pos.count; i++) {
          const y = pos.getY(i);
          const ny = norm.getY(i);
          if (ny < -0.9) {
            if (Math.abs(y) < 0.02) hasBottomRimDown = true;
            if (y > 0.5 && y < bodyH - 0.2) hasRecessedCeilingDown = true;
          }
        }
        expect(hasBottomRimDown).toBe(true);
        expect(hasRecessedCeilingDown).toBe(true);
      }
    }
  });
});
