import {
  BaseplateOption,
  getBrickOccupiedCells,
  getBrickStudCells,
} from '../nanoblock/catalog';
import { LAYER_HEIGHT_MM, STUD_PITCH_MM } from '../nanoblock/constants';
import {
  AssemblyGroupingMode,
  AssemblyStep,
  PlacedBrick,
  StepPartSummary,
} from './types';

function summarizeStepParts(bricks: PlacedBrick[]): StepPartSummary[] {
  const map = new Map<string, StepPartSummary>();
  for (const b of bricks) {
    const key = `${b.partId}::${b.colorId}`;
    const existing = map.get(key);
    if (existing) {
      existing.count++;
    } else {
      map.set(key, { partId: b.partId, colorId: b.colorId, count: 1 });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.count - a.count);
}

function computeCenterMm(bricks: PlacedBrick[]): [number, number, number] {
  if (bricks.length === 0) return [0, 0, 0];
  let sx = 0;
  let sy = 0;
  let sz = 0;
  let count = 0;
  for (const b of bricks) {
    for (const c of getBrickOccupiedCells(b)) {
      sx += (c.x + 0.5) * STUD_PITCH_MM;
      sy += (c.y + 0.5) * LAYER_HEIGHT_MM;
      sz += (c.z + 0.5) * STUD_PITCH_MM;
      count++;
    }
  }
  if (count === 0) return [0, 0, 0];
  return [sx / count, sy / count, sz / count];
}

/**
 * Generates a physically ordered, crystal-clear bottom-up assembly sequence
 * (baseplate first if enabled, then layer-by-layer from y=0 upwards, anchored core
 * bricks before cantilevers, back-to-front so placed pieces don't obscure view).
 */
export function buildAssemblyPlan(
  bricks: PlacedBrick[],
  mode: AssemblyGroupingMode = 'smart',
  baseplate: BaseplateOption = 'none'
): AssemblyStep[] {
  if (bricks.length === 0) return [];

  // Map studs from below to compute direct support count per brick
  const studPositions = new Set<string>();
  for (const b of bricks) {
    for (const s of getBrickStudCells(b)) {
      studPositions.add(`${s.x},${s.y},${s.z}`);
    }
  }

  const supportCountMap = new Map<string, number>();
  for (const b of bricks) {
    if (b.y === 0) {
      supportCountMap.set(b.id, 999);
      continue;
    }
    let cnt = 0;
    for (const c of getBrickOccupiedCells(b)) {
      if (studPositions.has(`${c.x},${c.y - 1},${c.z}`)) cnt++;
    }
    supportCountMap.set(b.id, cnt);
  }

  // Group bricks by layer Y
  const byLayer = new Map<number, PlacedBrick[]>();
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const b of bricks) {
    const arr = byLayer.get(b.y) ?? [];
    arr.push(b);
    byLayer.set(b.y, arr);
    for (const c of getBrickOccupiedCells(b)) {
      if (c.x < minX) minX = c.x;
      if (c.x > maxX) maxX = c.x;
      if (c.z < minZ) minZ = c.z;
      if (c.z > maxZ) maxZ = c.z;
    }
  }

  const sortedLayers = Array.from(byLayer.keys()).sort((a, b) => a - b);
  const steps: AssemblyStep[] = [];
  let cumulative = 0;

  if (baseplate !== 'none') {
    const cx = ((minX + maxX + 1) * 0.5) * STUD_PITCH_MM;
    const cz = ((minZ + maxZ + 1) * 0.5) * STUD_PITCH_MM;
    steps.push({
      stepNumber: 1,
      layerY: -1,
      isBaseplate: true,
      brickIds: [],
      partsSummary: [
        {
          partId: baseplate === '10x10' ? 'bp10x10' : 'bp20x20',
          colorId: 'light_gray',
          count: 1,
        },
      ],
      focusPointMm: [cx, 0, cz],
      cumulativeBricks: 0,
    });
  }

  for (const y of sortedLayers) {
    const layerList = [...byLayer.get(y)!];
    // Sort within layer: auto-supports & well-supported core pieces first, then back-to-front (z asc, x asc)
    layerList.sort((a, b) => {
      const supA = (a.isAutoSupport ? 1000 : 0) + (supportCountMap.get(a.id) ?? 0);
      const supB = (b.isAutoSupport ? 1000 : 0) + (supportCountMap.get(b.id) ?? 0);
      if (supA !== supB && (supA === 0 || supB === 0 || Math.abs(supA - supB) >= 4)) {
        return supB - supA;
      }
      if (a.z !== b.z) return a.z - b.z;
      return a.x - b.x;
    });

    if (mode === 'layer') {
      cumulative += layerList.length;
      steps.push({
        stepNumber: steps.length + 1,
        layerY: y,
        brickIds: layerList.map((b) => b.id),
        partsSummary: summarizeStepParts(layerList),
        focusPointMm: computeCenterMm(layerList),
        cumulativeBricks: cumulative,
      });
    } else if (mode === 'brick') {
      for (const b of layerList) {
        cumulative += 1;
        steps.push({
          stepNumber: steps.length + 1,
          layerY: y,
          brickIds: [b.id],
          partsSummary: [{ partId: b.partId, colorId: b.colorId, count: 1 }],
          focusPointMm: computeCenterMm([b]),
          cumulativeBricks: cumulative,
        });
      }
    } else {
      // 'smart' mode: group 1..4 bricks per step that share partId & colorId on the same layer
      const used = new Set<string>();
      for (let i = 0; i < layerList.length; i++) {
        const seed = layerList[i];
        if (used.has(seed.id)) continue;
        used.add(seed.id);
        const group: PlacedBrick[] = [seed];

        for (let j = i + 1; j < layerList.length && group.length < 4; j++) {
          const cand = layerList[j];
          if (used.has(cand.id)) continue;
          if (cand.partId === seed.partId && cand.colorId === seed.colorId) {
            // Prefer spatially nearby pieces or symmetry pairs
            const dist = Math.abs(cand.x - seed.x) + Math.abs(cand.z - seed.z);
            if (dist <= 10 || group.length < 2) {
              used.add(cand.id);
              group.push(cand);
            }
          }
        }

        cumulative += group.length;
        steps.push({
          stepNumber: steps.length + 1,
          layerY: y,
          brickIds: group.map((b) => b.id),
          partsSummary: summarizeStepParts(group),
          focusPointMm: computeCenterMm(group),
          cumulativeBricks: cumulative,
        });
      }
    }
  }

  return steps;
}
