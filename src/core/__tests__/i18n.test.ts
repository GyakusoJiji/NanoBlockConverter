import { describe, expect, it } from 'vitest';
import { computeBom, generateHtmlInstructionsDocument } from '../export/bomExporter';
import { createSampleModel, SAMPLE_MODELS } from '../importers/sampleModels';
import { createDefaultModelEditState } from '../importers/types';
import { applyModelEdits } from '../mesh/meshTransform';
import { NANOBLOCK_PARTS } from '../nanoblock/catalog';
import { KAWADA_COLORS } from '../nanoblock/colors';
import { buildAssemblyPlan } from '../solver/assemblyPlanner';
import { solveBricksFromVoxels } from '../solver/brickSolver';
import { validateBuildability } from '../solver/buildability';
import { createDefaultSolverOptions, PlacedBrick } from '../solver/types';
import { voxelizeMesh } from '../solver/voxelizer';
import { getColorName, getPartName, getTranslations } from '../../i18n/translations';

describe('Japanese / English Localization (i18n)', () => {
  it('provides non-empty Japanese and English names and descriptions for all parts and colors', () => {
    for (const part of NANOBLOCK_PARTS) {
      expect(part.nameJa.trim().length).toBeGreaterThan(0);
      expect(part.nameEn.trim().length).toBeGreaterThan(0);
      expect(part.descriptionJa.trim().length).toBeGreaterThan(0);
      expect(part.descriptionEn.trim().length).toBeGreaterThan(0);
      expect(getPartName(part.id, 'ja')).toBe(part.nameJa);
      expect(getPartName(part.id, 'en')).toBe(part.nameEn);
    }

    for (const color of KAWADA_COLORS) {
      expect(color.nameJa.trim().length).toBeGreaterThan(0);
      expect(color.nameEn.trim().length).toBeGreaterThan(0);
      expect(getColorName(color.id, 'ja')).toBe(color.nameJa);
      expect(getColorName(color.id, 'en')).toBe(color.nameEn);
    }

    expect(getTranslations('ja').header.langModeLabel).toBe('Japanese');
    expect(getTranslations('en').header.langModeLabel).toBe('English');
  });

  it('provides bilingual metadata for all sample models', () => {
    for (const info of SAMPLE_MODELS) {
      expect(info.nameJa.trim().length).toBeGreaterThan(0);
      expect(info.nameEn.trim().length).toBeGreaterThan(0);
      expect(info.subtitleJa.trim().length).toBeGreaterThan(0);
      expect(info.subtitleEn.trim().length).toBeGreaterThan(0);

      const mesh = createSampleModel(info.id);
      expect(mesh.nameEn).toBeTruthy();
      expect(mesh.metadataNotesEn?.length).toBeGreaterThan(0);
      for (const slot of mesh.materialSlots) {
        expect(slot.nameEn?.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('populates both messageJa and messageEn on buildability issues', () => {
    const broken: PlacedBrick[] = [
      { id: 'b0', partId: 'b2x2', x: 0, y: 0, z: 0, rotation: 0, colorId: 'red' },
      { id: 'f1', partId: 'f2x2', x: 0, y: 1, z: 0, rotation: 0, colorId: 'blue' },
      { id: 'b2', partId: 'b2x2', x: 0, y: 2, z: 0, rotation: 0, colorId: 'white' },
    ];
    const report = validateBuildability(broken, 'none');
    expect(report.issues.length).toBeGreaterThan(0);
    for (const issue of report.issues) {
      expect(issue.messageJa.trim().length).toBeGreaterThan(0);
      expect(issue.messageEn.trim().length).toBeGreaterThan(0);
    }
  });

  it('generates localized HTML instructions in both Japanese (default) and English', () => {
    const opts = createDefaultSolverOptions();
    const sample = createSampleModel('shiba');
    const edit = createDefaultModelEditState();
    edit.targetStuds = 12;
    const tm = applyModelEdits(sample, edit);
    const grid = voxelizeMesh(tm, opts);
    const solve = solveBricksFromVoxels(grid, opts);
    const steps = buildAssemblyPlan(solve.bricks, 'smart', opts.baseplate);
    const bom = computeBom(solve.bricks, opts.baseplate);

    const htmlJa = generateHtmlInstructionsDocument(
      sample.name,
      solve.bricks,
      steps,
      bom,
      opts.baseplate
    );
    expect(htmlJa).toContain('<html lang="ja">');
    expect(htmlJa).toContain('斜視図');
    expect(htmlJa).toContain('ナノブロック組立説明書');

    const htmlEn = generateHtmlInstructionsDocument(
      sample.nameEn ?? sample.name,
      solve.bricks,
      steps,
      bom,
      opts.baseplate,
      'en'
    );
    expect(htmlEn).toContain('<html lang="en">');
    expect(htmlEn).toContain('Isometric View');
    expect(htmlEn).toContain('NanoBlock Assembly Instructions');
  });
});
