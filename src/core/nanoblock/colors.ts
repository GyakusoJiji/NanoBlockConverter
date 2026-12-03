export type ColorTier = 'starter' | 'standard' | 'clear';

export interface NanoColor {
  id: string;
  nameJa: string;
  nameEn: string;
  hex: string;
  rgb: [number, number, number];
  lab: [number, number, number];
  translucent: boolean;
  tier: ColorTier;
}

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return [isNaN(r) ? 200 : r, isNaN(g) ? 200 : g, isNaN(b) ? 200 : b];
  }
  const num = parseInt(clean.slice(0, 6), 16);
  if (isNaN(num)) return [200, 200, 200];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function rgbToHex(rgb: [number, number, number]): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(rgb[0]), clamp(rgb[1]), clamp(rgb[2])]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

/**
 * Convert sRGB (0..255) to CIE L*a*b* (D65) for perceptually uniform color matching.
 */
export function rgbToLab(rgb: [number, number, number]): [number, number, number] {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const r = toLinear(rgb[0]);
  const g = toLinear(rgb[1]);
  const b = toLinear(rgb[2]);

  // sRGB D65 matrix
  const x = (r * 0.4124564 + g * 0.3575761 + b * 0.1804375) / 0.95047;
  const y = (r * 0.2126729 + g * 0.7151522 + b * 0.0721750) / 1.0;
  const z = (r * 0.0193339 + g * 0.1191920 + b * 0.9503041) / 1.08883;

  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);

  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

interface RawColorDef {
  id: string;
  nameJa: string;
  nameEn: string;
  hex: string;
  translucent?: boolean;
  tier: ColorTier;
}

const RAW_KAWADA_COLORS: RawColorDef[] = [
  // Basic / Neutrals (Starter + Standard)
  { id: 'white', nameJa: 'ホワイト', nameEn: 'White', hex: '#F6F7F9', tier: 'starter' },
  { id: 'black', nameJa: 'ブラック', nameEn: 'Black', hex: '#1F2227', tier: 'starter' },
  { id: 'light_gray', nameJa: 'ライトグレー', nameEn: 'Light Gray', hex: '#B9BFC7', tier: 'starter' },
  { id: 'dark_gray', nameJa: 'ダークグレー', nameEn: 'Dark Gray', hex: '#5A606B', tier: 'starter' },
  { id: 'warm_gray', nameJa: 'ウォームグレー', nameEn: 'Warm Gray', hex: '#959189', tier: 'standard' },
  { id: 'beige', nameJa: 'ベージュ', nameEn: 'Beige', hex: '#E3D0B1', tier: 'starter' },

  // Reds / Pinks / Oranges
  { id: 'red', nameJa: 'レッド', nameEn: 'Red', hex: '#D7282F', tier: 'starter' },
  { id: 'dark_red', nameJa: 'ダークレッド', nameEn: 'Dark Red', hex: '#881B25', tier: 'standard' },
  { id: 'orange', nameJa: 'オレンジ', nameEn: 'Orange', hex: '#F26B1D', tier: 'starter' },
  { id: 'pink', nameJa: 'ピンク', nameEn: 'Pink', hex: '#F48EB1', tier: 'starter' },
  { id: 'magenta', nameJa: 'マゼンタ', nameEn: 'Magenta', hex: '#D4267B', tier: 'standard' },

  // Yellows
  { id: 'yellow', nameJa: 'イエロー', nameEn: 'Yellow', hex: '#F6D32D', tier: 'starter' },
  { id: 'chrome_yellow', nameJa: 'クロムイエロー', nameEn: 'Chrome Yellow', hex: '#F4A61B', tier: 'standard' },
  { id: 'cream_yellow', nameJa: 'クリームイエロー', nameEn: 'Cream Yellow', hex: '#F8E69D', tier: 'standard' },

  // Greens
  { id: 'green', nameJa: 'グリーン', nameEn: 'Green', hex: '#28964A', tier: 'starter' },
  { id: 'dark_green', nameJa: 'ダークグリーン', nameEn: 'Dark Green', hex: '#185A34', tier: 'standard' },
  { id: 'light_green', nameJa: 'ライトグリーン', nameEn: 'Light Green', hex: '#7DC846', tier: 'standard' },

  // Blues & Purples
  { id: 'blue', nameJa: 'ブルー', nameEn: 'Blue', hex: '#1E64C8', tier: 'starter' },
  { id: 'cobalt_blue', nameJa: 'コバルトブルー', nameEn: 'Cobalt Blue', hex: '#14449B', tier: 'standard' },
  { id: 'dark_blue', nameJa: 'ダークブルー', nameEn: 'Dark Blue', hex: '#192954', tier: 'standard' },
  { id: 'pastel_blue', nameJa: 'パステルブルー', nameEn: 'Pastel Blue', hex: '#8BC5EA', tier: 'standard' },
  { id: 'cerulean_blue', nameJa: 'セルリアンブルー', nameEn: 'Cerulean Blue', hex: '#289ED8', tier: 'standard' },
  { id: 'purple', nameJa: 'パープル', nameEn: 'Purple', hex: '#75389B', tier: 'standard' },
  { id: 'light_purple', nameJa: 'ライトパープル', nameEn: 'Light Purple', hex: '#AE86C8', tier: 'standard' },

  // Earth / Browns
  { id: 'brown', nameJa: 'ブラウン', nameEn: 'Brown', hex: '#684029', tier: 'starter' },
  { id: 'camel', nameJa: 'キャメル', nameEn: 'Camel', hex: '#C78A4B', tier: 'starter' },
  { id: 'gold_brown', nameJa: 'ゴールドブラウン', nameEn: 'Gold Brown', hex: '#9D6A2F', tier: 'standard' },

  // Clear / Translucent Colors
  { id: 'clear', nameJa: 'クリア (透明)', nameEn: 'Clear', hex: '#DDF0FA', translucent: true, tier: 'clear' },
  { id: 'clear_blue', nameJa: 'クリアブルー', nameEn: 'Clear Blue', hex: '#50B4F2', translucent: true, tier: 'clear' },
  { id: 'clear_red', nameJa: 'クリアレッド', nameEn: 'Clear Red', hex: '#EE4B5A', translucent: true, tier: 'clear' },
  { id: 'clear_orange', nameJa: 'クリアオレンジ', nameEn: 'Clear Orange', hex: '#F6913B', translucent: true, tier: 'clear' },
  { id: 'clear_yellow', nameJa: 'クリアイエロー', nameEn: 'Clear Yellow', hex: '#F8DF52', translucent: true, tier: 'clear' },
  { id: 'clear_green', nameJa: 'クリアグリーン', nameEn: 'Clear Green', hex: '#4BC67D', translucent: true, tier: 'clear' },
];

export const KAWADA_COLORS: NanoColor[] = RAW_KAWADA_COLORS.map((c) => {
  const rgb = hexToRgb(c.hex);
  return {
    id: c.id,
    nameJa: c.nameJa,
    nameEn: c.nameEn,
    hex: c.hex,
    rgb,
    lab: rgbToLab(rgb),
    translucent: Boolean(c.translucent),
    tier: c.tier,
  };
});

export const COLORS_BY_ID: Record<string, NanoColor> = Object.fromEntries(
  KAWADA_COLORS.map((c) => [c.id, c])
);

export function getNanoColorById(id: string): NanoColor {
  return COLORS_BY_ID[id] ?? COLORS_BY_ID['white'];
}

export type PalettePreset = 'starter12' | 'standard27' | 'all33';

export function getColorsForPreset(preset: PalettePreset): NanoColor[] {
  if (preset === 'starter12') {
    return KAWADA_COLORS.filter((c) => c.tier === 'starter');
  }
  if (preset === 'standard27') {
    return KAWADA_COLORS.filter((c) => !c.translucent);
  }
  return KAWADA_COLORS;
}

/**
 * Finds the perceptually closest official Kawada NanoBlock color using CIE Lab distance.
 * By default restricts to opaque colors unless clear colors are explicitly included.
 */
export function findNearestNanoColor(
  rgb: [number, number, number],
  allowedIds?: Set<string> | string[]
): NanoColor {
  const targetLab = rgbToLab(rgb);
  let candidates: NanoColor[];
  if (allowedIds) {
    const idSet = allowedIds instanceof Set ? allowedIds : new Set(allowedIds);
    candidates = KAWADA_COLORS.filter((c) => idSet.has(c.id));
  } else {
    candidates = KAWADA_COLORS.filter((c) => !c.translucent);
  }
  if (candidates.length === 0) {
    candidates = KAWADA_COLORS.filter((c) => !c.translucent);
  }

  let best = candidates[0];
  let bestDist = Infinity;
  for (const c of candidates) {
    const dL = targetLab[0] - c.lab[0];
    const da = targetLab[1] - c.lab[1];
    const db = targetLab[2] - c.lab[2];
    const dist = dL * dL + da * da + db * db;
    if (dist < bestDist) {
      bestDist = dist;
      best = c;
    }
  }
  return best;
}
