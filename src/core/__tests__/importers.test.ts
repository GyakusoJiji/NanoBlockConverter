import { describe, expect, it } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import { parseStlBuffer } from '../importers/stlParser';
import { decodePaintColorSubdivision, parse3mfBuffer } from '../importers/threemfParser';

function createBinaryStlBuffer(headerText: string, triangleCount: number, colorAttr = 0): ArrayBuffer {
  const buf = new ArrayBuffer(84 + triangleCount * 50);
  const bytes = new Uint8Array(buf);
  const enc = new TextEncoder().encode(headerText);
  bytes.set(enc.slice(0, 80), 0);

  const view = new DataView(buf);
  view.setUint32(80, triangleCount, true);

  for (let t = 0; t < triangleCount; t++) {
    const off = 84 + t * 50;
    // normal
    view.setFloat32(off, 0, true);
    view.setFloat32(off + 4, 0, true);
    view.setFloat32(off + 8, 1, true);
    // v1, v2, v3
    view.setFloat32(off + 12, t, true);
    view.setFloat32(off + 16, 0, true);
    view.setFloat32(off + 20, 0, true);

    view.setFloat32(off + 24, t + 1, true);
    view.setFloat32(off + 28, 0, true);
    view.setFloat32(off + 32, 0, true);

    view.setFloat32(off + 36, t, true);
    view.setFloat32(off + 40, 1, true);
    view.setFloat32(off + 44, 5, true);

    view.setUint16(off + 48, colorAttr, true);
  }
  return buf;
}

describe('STL and Bambu Lab 3MF Importers', () => {
  it('parses ASCII STL and converts Z-up to Y-up grounded at minY=0', () => {
    const ascii = `solid cube_test
  facet normal 0 0 1
    outer loop
      vertex 0 0 10
      vertex 10 0 10
      vertex 0 10 10
    endloop
  endfacet
endsolid cube_test`;
    const buf = strToU8(ascii).buffer as ArrayBuffer;
    const mesh = parseStlBuffer(buf, 'test_ascii.stl');
    expect(mesh.sourceFormat).toBe('stl');
    expect(mesh.triangleSlotIndices.length).toBe(1);
    expect(mesh.bounds.min[1]).toBeCloseTo(0, 4);
  });

  it('parses Binary STL even when header begins with "solid " and extracts VisCAM color', () => {
    // 15-bit VisCAM color: bit 15 = 1, R=31, G=0, B=0 -> 0x8000 | (31 << 10) = 0xFC00
    const buf = createBinaryStlBuffer('solid sneaky binary header', 2, 0xfc00);
    const mesh = parseStlBuffer(buf, 'binary_sneaky.stl');
    expect(mesh.triangleSlotIndices.length).toBe(2);
    expect(mesh.materialSlots.length).toBeGreaterThan(1);
    expect(mesh.materialSlots[1].colorHex.toLowerCase()).toBe('#ff0000');
  });

  it('decodes Bambu paint_color leaf and subdivided triangle nibbles accurately', () => {
    // Leaf: '4' -> slot 0 (filament 1), '8' -> slot 1 (filament 2), '0C' -> slot 2 (filament 3), '1C' -> slot 3
    expect(decodePaintColorSubdivision('4', [0, 0, 0], [2, 0, 0], [0, 2, 0], 0)[0].slot).toBe(0);
    expect(decodePaintColorSubdivision('8', [0, 0, 0], [2, 0, 0], [0, 2, 0], 0)[0].slot).toBe(1);
    expect(decodePaintColorSubdivision('0C', [0, 0, 0], [2, 0, 0], [0, 2, 0], 0)[0].slot).toBe(2);
    expect(decodePaintColorSubdivision('1C', [0, 0, 0], [2, 0, 0], [0, 2, 0], 0)[0].slot).toBe(3);

    // Subdivided triangle: read right-to-left: '1' (1 split, special=0) -> child1 '4' (slot 0), child2 '8' (slot 1)
    const subs = decodePaintColorSubdivision('841', [0, 0, 0], [2, 0, 0], [0, 2, 0], 0);
    expect(subs.length).toBe(2);
    expect(subs.map((s) => s.slot)).toEqual([0, 1]);
  });

  it('parses Bambu Lab .3mf ZIP with component path, transforms, filament_colour, and paint_color', () => {
    const mainModelXml = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:p="http://schemas.microsoft.com/3dmanufacturing/production/2015/06">
  <resources>
    <object id="10" type="model">
      <components>
        <component p:path="/3D/Objects/part_a.model" objectid="1" transform="1 0 0 0 1 0 0 0 1 5 0 0" />
      </components>
    </object>
  </resources>
  <build>
    <item objectid="10" transform="1 0 0 0 1 0 0 0 1 0 0 0" />
  </build>
</model>`;

    const subModelXml = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
  <resources>
    <object id="1" type="model">
      <mesh>
        <vertices>
          <vertex x="0" y="0" z="0" />
          <vertex x="10" y="0" z="0" />
          <vertex x="0" y="10" z="0" />
          <vertex x="0" y="0" z="10" />
        </vertices>
        <triangles>
          <triangle v1="0" v2="1" v3="2" paint_color="4" />
          <triangle v1="0" v2="1" v3="3" paint_color="8" />
          <triangle v1="1" v2="2" v3="3" paint_color="0C" />
          <triangle v1="0" v2="2" v3="3" paint_color="841" />
        </triangles>
      </mesh>
    </object>
  </resources>
</model>`;

    const projectSettingsJson = JSON.stringify({
      filament_colour: ['#FFFFFF', '#D7282F', '#1E64C8', '#F6D32D'],
      filament_type: ['PLA', 'PLA', 'PLA', 'PLA'],
    });

    const modelSettingsXml = `<?xml version="1.0" encoding="UTF-8"?>
<config>
  <object id="10">
    <metadata key="extruder" value="2" />
  </object>
</config>`;

    const zipped = zipSync({
      '3D/3dmodel.model': strToU8(mainModelXml),
      '3D/Objects/part_a.model': strToU8(subModelXml),
      'Metadata/project_settings.config': strToU8(projectSettingsJson),
      'Metadata/model_settings.config': strToU8(modelSettingsXml),
    });

    const mesh = parse3mfBuffer(zipped.buffer as ArrayBuffer, 'bambu_demo.3mf');
    expect(mesh.sourceFormat).toBe('3mf');
    expect(mesh.materialSlots.length).toBe(4);
    expect(mesh.materialSlots[1].colorHex).toBe('#D7282F');
    expect(mesh.materialSlots[2].colorHex).toBe('#1E64C8');
    // 3 single triangles + 1 subdivided into 2 = 5 triangles!
    expect(mesh.triangleSlotIndices.length).toBe(5);
    expect(Array.from(mesh.triangleSlotIndices)).toEqual([0, 1, 2, 0, 1]);
  });
});
