// The patterns that a stereogram repeats: a tile one period wide and as tall
// as the image, RGB.

export const PALETTES: Record<string, string[]> = {
  rosso: ["fbf8f4", "e9e2da", "e0262f", "9e1520", "1c1416"],
  sakura: ["fff4f6", "ffc8d6", "f283a6", "8e5ba8", "2b2246"],
  notte: ["0b1d3a", "1f4e8c", "3fa7d6", "f6c85f", "f25f5c"],
  fosforo: ["050a06", "0d2a12", "1f7a2c", "5cff7a", "d8ffd8"],
  laguna: ["02161f", "06505e", "0aa1a3", "8fe3cf", "f9f5d7"],
  carta: ["f7f3ea", "e4d7c3", "a8c3c8", "e8a598", "3c4a5a"],
  mono: ["000000", "ffffff"],
};

export const STYLES = ["coriandoli", "pixel", "punti", "nebbia", "mosaico", "foto"] as const;
export type Style = (typeof STYLES)[number];

const rgb = (hex: string): [number, number, number] => [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

// mulberry32
function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A photo to repeat: RGB, w x h.
export interface Picture {
  w: number;
  h: number;
  rgb: Uint8Array;
}

export function tile(style: Style, palette: string[], period: number, height: number, seed: number, picture?: Picture): Uint8Array {
  const out = new Uint8Array(period * height * 3);
  const colors = palette.map(rgb);
  const rand = random(seed);
  const put = (x: number, y: number, c: readonly number[]) => {
    const p = (y * period + x) * 3;
    out[p] = c[0];
    out[p + 1] = c[1];
    out[p + 2] = c[2];
  };
  // A dot of the random dots is one pixel on a screen, and grows with a print.
  const cell = Math.max(1, Math.round(height / 1800));

  if (style === "punti") {
    const cw = Math.ceil(period / cell);
    for (let y = 0; y < height; y += cell)
      for (let cx = 0; cx < cw; cx++) {
        const c = colors[Math.floor(rand() * colors.length)];
        for (let dy = 0; dy < cell && y + dy < height; dy++)
          for (let dx = 0; dx < cell && cx * cell + dx < period; dx++) put(cx * cell + dx, y + dy, c);
      }
  } else if (style === "coriandoli") {
    // Discs of the colors of the palette on its first color, the discs wrapped
    // across the edges of the tile so that the repeats join.
    for (let y = 0; y < height; y++) for (let x = 0; x < period; x++) put(x, y, colors[0]);
    const size = period / 12;
    const count = Math.round((period * height) / (size * size) * 1.6);
    for (let i = 0; i < count; i++) {
      const cx = rand() * period, cy = rand() * height;
      const r = size * (0.35 + rand() * 0.9);
      const c = colors[1 + Math.floor(rand() * (colors.length - 1))];
      for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(height - 1, cy + r); y++)
        for (let dx = -Math.ceil(r); dx <= r; dx++) {
          const d = Math.hypot(dx, y - cy);
          const a = Math.min(Math.max(r - d, 0), 1);
          if (a <= 0) continue;
          const x = ((Math.floor(cx) + dx) % period + period) % period;
          const p = (y * period + x) * 3;
          for (let ch = 0; ch < 3; ch++) out[p + ch] = out[p + ch] * (1 - a) + c[ch] * a;
        }
    }
  } else if (style === "pixel" || style === "nebbia") {
    // Value noise of four octaves, periodic in x, through the palette as a
    // gradient.
    const lattice = (n: number) => {
      const v = new Float32Array(n * (Math.ceil((height / period) * n) + 2));
      for (let i = 0; i < v.length; i++) v[i] = rand();
      return v;
    };
    const octaves = [3, 7, 15, 31].map((n) => ({ n, v: lattice(n) }));
    const smooth = (t: number) => t * t * (3 - 2 * t);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < period; x++) {
        let s = 0, w = 0, amp = 1;
        for (const { n, v } of octaves) {
          const u = (x / period) * n, vv = (y / period) * n;
          const i0 = Math.floor(u), j0 = Math.floor(vv);
          const fu = smooth(u - i0), fv = smooth(vv - j0);
          const at = (i: number, j: number) => v[j * n + (i % n)];
          const a = at(i0, j0) + (at(i0 + 1, j0) - at(i0, j0)) * fu;
          const b = at(i0, j0 + 1) + (at(i0 + 1, j0 + 1) - at(i0, j0 + 1)) * fu;
          s += (a + (b - a) * fv) * amp;
          w += amp;
          amp *= 0.55;
        }
        s = Math.min(Math.max((s / w - 0.5) * 2.4 + 0.5, 0), 0.9999) * (colors.length - 1);
        if (style === "pixel") {
          // Blocks of a twelfth of the period, each of one color of the
          // palette, chosen through the 4 x 4 matrix of Bayer.
          const b = Math.max(1, Math.round(period / 12));
          const bx = Math.floor(x / b), by = Math.floor(y / b);
          const threshold = (BAYER[(by % 4) * 4 + (bx % 4)] + 0.5) / 16;
          put(x, y, colors[Math.min(colors.length - 1, Math.floor(s) + (s - Math.floor(s) > threshold ? 1 : 0))]);
          continue;
        }
        const i = Math.floor(s), f = s - i;
        const c0 = colors[i], c1 = colors[i + 1];
        put(x, y, [c0[0] + (c1[0] - c0[0]) * f, c0[1] + (c1[1] - c0[1]) * f, c0[2] + (c1[2] - c0[2]) * f]);
      }
  } else if (style === "mosaico") {
    // Voronoi cells, periodic in x, each of one color of the palette, with a
    // seam of the darkest color.
    const n = Math.max(6, Math.round((height / period) * 9));
    const seeds = Array.from({ length: n }, () => ({ x: rand() * period, y: rand() * height, c: colors[Math.floor(rand() * colors.length)] }));
    const dark = colors.reduce((a, c) => (c[0] + c[1] + c[2] < a[0] + a[1] + a[2] ? c : a));
    const seam = Math.max(1, period / 90);
    // The seeds in bands of half a period: a pixel looks in the two bands
    // above and below its own.
    const band = period / 2;
    const bands: (typeof seeds)[] = Array.from({ length: Math.ceil(height / band) + 1 }, () => []);
    for (const s of seeds) bands[Math.floor(s.y / band)].push(s);
    const near = bands.map((_, b) => bands.slice(Math.max(0, b - 2), b + 3).flat());
    for (let y = 0; y < height; y++)
      for (let x = 0; x < period; x++) {
        let d1 = Infinity, d2 = Infinity, best = seeds[0];
        const b = Math.floor(y / band);
        for (const s of near[b]) {
          let dx = Math.abs(s.x - x);
          dx = Math.min(dx, period - dx);
          const d = Math.hypot(dx, s.y - y);
          if (d < d1) {
            d2 = d1;
            d1 = d;
            best = s;
          } else if (d < d2) d2 = d;
        }
        put(x, y, d2 - d1 < seam ? dark : best.c);
      }
  } else if (picture) {
    // The photo one period wide, repeated down the tile.
    const h = Math.max(1, Math.round((picture.h * period) / picture.w));
    for (let y = 0; y < height; y++)
      for (let x = 0; x < period; x++) {
        const sx = Math.min(picture.w - 1, Math.floor((x / period) * picture.w));
        const sy = Math.min(picture.h - 1, Math.floor(((y % h) / h) * picture.h));
        const p = (sy * picture.w + sx) * 3;
        put(x, y, [picture.rgb[p], picture.rgb[p + 1], picture.rgb[p + 2]]);
      }
  }
  return out;
}
