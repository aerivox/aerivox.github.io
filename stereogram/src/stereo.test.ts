import { expect, test } from "bun:test";
import { tile } from "./patterns";
import { stereogram } from "./stereo";

// The separation at which two pixels of a row repeat most often is the
// separation of the plane that the row shows.
function repeat(image: Uint8ClampedArray, width: number, y: number, x0: number, x1: number, lo: number, hi: number): number {
  let best = 0, bestScore = -1;
  for (let s = lo; s <= hi; s++) {
    let same = 0;
    for (let x = x0; x < x1; x++) {
      const a = (y * width + x - (s >> 1)) * 4, b = a + s * 4;
      if (image[a] === image[b] && image[a + 1] === image[b + 1] && image[a + 2] === image[b + 2]) same++;
    }
    if (same > bestScore) [best, bestScore] = [s, same];
  }
  return best;
}

const width = 600, height = 40, period = 80, mu = 1 / 3;
const square = (inner: number) => {
  const d = new Float32Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 200; x < 400; x++) d[y * width + x] = inner;
  return d;
};
const dots = tile("punti", ["000000", "ffffff", "ff0000", "00ff00"], period, height, 1);
// (1 - mu z) E / (2 - mu z) with E = 2 period.
const sep = (z: number) => Math.round(((1 - mu * z) * 2 * period) / (2 - mu * z));

test("a raised square repeats at a shorter separation than the ground", () => {
  const image = stereogram(square(1), width, height, dots, { period, mu, cross: false, oversample: 1, guides: false });
  expect(repeat(image, width, 20, 260, 340, 50, 90)).toBe(sep(1));
  expect(repeat(image, width, 20, 470, 560, 50, 90)).toBe(sep(0));
});

test("cross-eyed viewing gives the square the longer separation", () => {
  const image = stereogram(square(1), width, height, dots, { period, mu, cross: true, oversample: 1, guides: false });
  expect(repeat(image, width, 20, 260, 340, 50, 90)).toBe(sep(0));
  expect(repeat(image, width, 20, 470, 560, 50, 90)).toBe(sep(1));
});
