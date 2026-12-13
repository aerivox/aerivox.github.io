// Depth maps: of a silhouette, of a photo, and fitted into an image.

export interface DepthMap {
  w: number;
  h: number;
  depth: Float32Array;
}

// Places a map at the center of an image of width x height: scaled to cover
// the image, or to fit within fill of it.
export function fit(m: DepthMap, width: number, height: number, cover: boolean, fill: number): Float32Array {
  const out = new Float32Array(width * height);
  const s = cover ? Math.max(width / m.w, height / m.h) : Math.min(width / m.w, height / m.h) * fill;
  const ox = (width - m.w * s) / 2, oy = (height - m.h * s) / 2;
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5 - oy) / s - 0.5;
    if (v < -0.5 || v > m.h - 0.5) continue;
    const j = Math.min(Math.max(Math.floor(v), 0), m.h - 1), j1 = Math.min(j + 1, m.h - 1), fv = Math.min(Math.max(v - j, 0), 1);
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5 - ox) / s - 0.5;
      if (u < -0.5 || u > m.w - 0.5) continue;
      const i = Math.min(Math.max(Math.floor(u), 0), m.w - 1), i1 = Math.min(i + 1, m.w - 1), fu = Math.min(Math.max(u - i, 0), 1);
      const a = m.depth[j * m.w + i] + (m.depth[j * m.w + i1] - m.depth[j * m.w + i]) * fu;
      const b = m.depth[j1 * m.w + i] + (m.depth[j1 * m.w + i1] - m.depth[j1 * m.w + i]) * fu;
      // A map that does not cover the image fades out at its edges, so that
      // a subject cut by the edge of a photo does not end in a wall.
      const e = cover ? 1 : Math.min(1, Math.min(u + 0.5, m.w - 0.5 - u, v + 0.5, m.h - 0.5 - v) / (0.04 * Math.min(m.w, m.h)));
      out[y * width + x] = (a + (b - a) * fv) * e;
    }
  }
  return out;
}

// The squared euclidean distance of each pixel to the nearest pixel outside
// the shape, by the lower envelope of parabolas of Felzenszwalb and
// Huttenlocher, in each column and then in each row.
function distance(inside: Uint8Array, w: number, h: number): Float32Array {
  const INF = 1e20;
  const d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = inside[i] ? INF : 0;
  const n = Math.max(w, h);
  const f = new Float32Array(n), z = new Float32Array(n + 1), out = new Float32Array(n);
  const v = new Int32Array(n);
  const pass = (len: number) => {
    let k = 0;
    v[0] = 0;
    z[0] = -INF;
    z[1] = INF;
    for (let q = 1; q < len; q++) {
      let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) {
        k--;
        s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < len; q++) {
      while (z[k + 1] < q) k++;
      out[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
    }
  };
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = d[y * w + x];
    pass(h);
    for (let y = 0; y < h; y++) d[y * w + x] = out[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = d[y * w + x];
    pass(w);
    for (let x = 0; x < w; x++) d[y * w + x] = out[x];
  }
  return d;
}

// A silhouette inflated into a cushion: its edge at depth low, a round
// profile of radius r pixels, flat at 1 inside. relief adds the lightness of
// the picture inside the silhouette, so that the eyes of an emoji stand out.
export function cushion(rgba: Uint8ClampedArray, w: number, h: number, r: number, relief: number): DepthMap {
  const inside = new Uint8Array(w * h);
  for (let i = 0; i < inside.length; i++) inside[i] = rgba[i * 4 + 3] > 127 ? 1 : 0;
  const d2 = distance(inside, w, h);
  const depth = new Float32Array(w * h);
  const low = 0.3;
  for (let i = 0; i < depth.length; i++) {
    if (!inside[i]) continue;
    const t = Math.min(Math.sqrt(d2[i]) / r, 1);
    const round = Math.sqrt(1 - (1 - t) * (1 - t));
    const lum = (0.2126 * rgba[i * 4] + 0.7152 * rgba[i * 4 + 1] + 0.0722 * rgba[i * 4 + 2]) / 255;
    depth[i] = Math.min(1, low + (1 - low - relief) * round + relief * lum * round);
  }
  return { w, h, depth };
}

// The threshold of Otsu: the value that splits the histogram of v into two
// classes of the largest variance between them.
function otsu(v: Float32Array): number {
  const bins = new Float64Array(256);
  for (const x of v) bins[Math.min(255, Math.floor(x * 256))]++;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * bins[i];
  let w0 = 0, s0 = 0, best = 0, at = 128;
  for (let i = 0; i < 256; i++) {
    w0 += bins[i];
    if (!w0) continue;
    const w1 = v.length - w0;
    if (!w1) break;
    s0 += i * bins[i];
    const m0 = s0 / w0, m1 = (sum - s0) / w1;
    const between = w0 * w1 * (m0 - m1) * (m0 - m1);
    if (between > best) {
      best = between;
      at = i;
    }
  }
  return (at + 0.5) / 256;
}

// The relative inverse depth of a model, larger where nearer, as depths from
// 0 to 1 between its 1st and 99th percentiles. With subject, the nearer side
// of the threshold of Otsu stands on a flat ground at 0.
export function relief(raw: Float32Array, w: number, h: number, subject: boolean): DepthMap {
  const sorted = Float32Array.from(raw).sort();
  const lo = sorted[Math.floor(sorted.length * 0.01)], hi = sorted[Math.floor(sorted.length * 0.99)];
  const depth = new Float32Array(raw.length);
  for (let i = 0; i < raw.length; i++) depth[i] = Math.min(Math.max((raw[i] - lo) / (hi - lo || 1), 0), 1);
  if (subject) {
    const t = otsu(depth);
    const edge = 0.04;
    for (let i = 0; i < depth.length; i++) {
      const d = depth[i];
      const s = Math.min(Math.max((d - t + edge) / (2 * edge), 0), 1);
      depth[i] = s * s * (3 - 2 * s) * (0.3 + 0.7 * Math.max(d - t, 0) / (1 - t));
    }
  }
  return { w, h, depth };
}
