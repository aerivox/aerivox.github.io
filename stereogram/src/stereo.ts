// An autostereogram from a depth map, by the symmetric algorithm with hidden
// surface removal of Thimbleby, Inglis and Witten, "Displaying 3D images:
// algorithms for single-image random-dot stereograms" (IEEE Computer, 1994).
//
// A depth is 0 on the far plane and 1 on the near plane. The far plane lies
// at the distance of the screen behind it, and the near plane at mu of that
// distance in front of the far plane. E is the distance of the eyes, and the
// separation on the screen of the two pixels that show a point of depth z is
// (1 - mu z) E / (2 - mu z): E / 2 on the far plane. The far separation is
// the period of the pattern.

export interface Options {
  period: number; // the far separation, in pixels of the image
  mu: number; // the depth of field, a fraction of the viewing distance
  cross: boolean; // cross-eyed viewing: the depths invert
  oversample: number; // the columns of a pixel in the computation
  guides: boolean; // two dots at the far separation, to converge on
}

// tile is RGB, period pixels wide and height pixels tall. Each pixel takes the
// tile at a coordinate: a linked pixel the coordinate of the pixel it is
// linked to, and a pixel that no constraint links the coordinate of its right
// neighbour less one, so that the pattern goes on across a hidden surface
// without a seam.
export function stereogram(depth: Float32Array, width: number, height: number, tile: Uint8Array, o: Options): Uint8ClampedArray {
  const k = o.oversample;
  const wide = width * k;
  const E = 2 * o.period * k;
  const mu = o.mu;
  const out = new Uint8ClampedArray(width * height * 4);
  const Z = new Float32Array(wide);
  const same = new Int32Array(wide);
  const at = new Int32Array(wide);
  const P = o.period * k;
  const sep = (z: number) => Math.round(((1 - mu * z) * E) / (2 - mu * z));
  const step = 2 / (mu * E);
  // A surface can hide a point only within reach columns of it, where the line
  // of sight is still below the near plane; near is the nearest depth within
  // reach of each column, by a sliding maximum.
  const reach = Math.ceil(1 / ((2 - mu) * step)) + 1;
  const near = new Float32Array(wide);
  const deque = new Int32Array(wide);

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < wide; x++) {
      const u = Math.min(Math.max((x + 0.5) / k - 0.5, 0), width - 1);
      const a = Math.floor(u);
      const b = Math.min(a + 1, width - 1);
      const z = depth[row + a] + (depth[row + b] - depth[row + a]) * (u - a);
      Z[x] = o.cross ? 1 - z : z;
      same[x] = x;
    }
    let head = 0, tail = 0;
    for (let x = 0, add = 0; x < wide; x++) {
      for (; add < wide && add <= x + reach; add++) {
        while (tail > head && Z[deque[tail - 1]] <= Z[add]) tail--;
        deque[tail++] = add;
      }
      while (deque[head] < x - reach) head++;
      near[x] = Z[deque[head]];
    }
    for (let x = 0; x < wide; x++) {
      const z = Z[x];
      const s = sep(z);
      let left = x - (s >> 1);
      let right = left + s;
      if (left < 0 || right >= wide) continue;
      // The point is hidden from an eye when a surface between that eye and
      // the point, at the column x - t or x + t, is nearer than the line of
      // sight there.
      let visible = true;
      for (let t = 1; near[x] > z; t++) {
        const zt = z + (2 - mu * z) * t * step;
        if (zt >= 1 || x - t < 0 || x + t >= wide) break;
        if (Z[x - t] >= zt || Z[x + t] >= zt) {
          visible = false;
          break;
        }
      }
      if (!visible) continue;
      for (let l = same[left]; l !== left && l !== right; l = same[left]) {
        if (l < right) left = l;
        else {
          left = right;
          right = l;
        }
      }
      same[left] = right;
    }
    const tileRow = y * o.period * 3;
    for (let x = wide - 1; x >= 0; x--) at[x] = same[x] !== x ? at[same[x]] : x === wide - 1 ? x % P : (at[x + 1] - 1 + P) % P;
    // Each row shifts its texture so that the middle column matches the
    // rows around it: the drift that a raised region causes splits between
    // the two sides, and its seam is half as wide.
    const mid = wide >> 1, shift = (mid % P) - at[mid] + P;
    for (let x = 0; x < wide; x++) at[x] = (at[x] + shift) % P;
    for (let x = 0; x < width; x++) {
      let r = 0, g = 0, bl = 0;
      for (let i = 0; i < k; i++) {
        const t = tileRow + Math.floor(at[x * k + i] / k) * 3;
        r += tile[t];
        g += tile[t + 1];
        bl += tile[t + 2];
      }
      const p = (row + x) * 4;
      out[p] = r / k;
      out[p + 1] = g / k;
      out[p + 2] = bl / k;
      out[p + 3] = 255;
    }
  }
  if (o.guides) {
    // The dots stand on the plane of the ground: the far plane, or the near
    // plane in cross-eyed viewing.
    const s = sep(o.cross ? 1 : 0) / k;
    const r = Math.max(4, Math.round(Math.min(width, height) / 160));
    const cy = Math.round(Math.max(r * 4, height * 0.045));
    for (const cx of [width / 2 - s / 2, width / 2 + s / 2]) dot(out, width, height, cx, cy, r);
  }
  return out;
}

// A black dot in a white ring.
function dot(out: Uint8ClampedArray, width: number, height: number, cx: number, cy: number, r: number) {
  const ring = r * 1.5;
  for (let y = Math.floor(cy - ring - 1); y <= cy + ring + 1; y++)
    for (let x = Math.floor(cx - ring - 1); x <= cx + ring + 1; x++) {
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      const white = Math.min(Math.max(ring + 0.5 - d, 0), 1);
      const black = Math.min(Math.max(r + 0.5 - d, 0), 1);
      const p = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) out[p + c] = (out[p + c] * (1 - white) + 255 * white) * (1 - black);
    }
}
