// The text and the emoji as a depth map.

import { crop, cushion } from "../depth";
import { render } from "./stage";
import { s, sizeOf, sources } from "./state";

// Anton is tall and narrow: in capitals each letter is a column, which
// keeps its shape in depth and grows large in a tall frame.
const anton = new FontFace("Anton", "url(fonts/anton.woff2)");
let fontReady: Promise<unknown> = anton.load().then((f) => document.fonts.add(f)).catch(() => {});
// The lines of the text that make its letters largest in a frame of the
// given aspect: words go to balanced lines, and a long word alone breaks
// in two when that makes its letters half as large again.
function layout(words: string[], width: (l: string) => number, em: number, aspect: number): string[] {
  const scale = (lines: string[]) => Math.min(aspect / Math.max(...lines.map(width)), 1 / (lines.length * em));
  const options: string[][] = [];
  for (let k = 1; k <= Math.min(4, words.length); k++) {
    const target = words.join(" ").length / k;
    const lines: string[] = [];
    let line = "";
    for (const w of words) {
      if (line && line.length + w.length / 2 > target && lines.length < k - 1) {
        lines.push(line);
        line = w;
      } else line = line ? line + " " + w : w;
    }
    options.push([...lines, line]);
  }
  const best = options.reduce((a, b) => (scale(b) > scale(a) ? b : a));
  if (words.length === 1 && words[0].length >= 6 && !/\p{Extended_Pictographic}/u.test(words[0])) {
    const chars = [...words[0]], half = Math.ceil(chars.length / 2);
    const split = [chars.slice(0, half).join(""), chars.slice(half).join("")];
    if (scale(split) > scale(best) * 1.5) return split;
  }
  return best;
}
export async function makeText() {
  await fontReady;
  const emoji = /\p{Extended_Pictographic}/u.test(s.text);
  const typed = (s.text.trim() || " ").toUpperCase().split("\n").slice(0, 4);
  const px = 220;
  const font = `${emoji ? "800" : "400"} ${px}px ${emoji ? '"Rubik"' : '"Anton"'}, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  const c = document.createElement("canvas");
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.font = font;
  g.font = font;
  const caps = g.measureText("H");
  const lh = emoji ? px * 1.02 : (caps.actualBoundingBoxAscent + caps.actualBoundingBoxDescent) * 1.18;
  const [fw, fh] = sizeOf(s.size);
  const width = (l: string) => g.measureText(l).width;
  // A typed line break is kept; one line of words is laid out to the frame.
  const lines = typed.length > 1 ? typed : layout(typed[0].split(/\s+/), width, lh, fw / fh);
  const pad = Math.round(px * 0.3);
  c.width = Math.ceil(Math.max(...lines.map(width), px * 0.6)) + pad * 2;
  c.height = Math.ceil(lh * lines.length) + pad * 2;
  g.font = font;
  g.fillStyle = "#fff";
  g.textAlign = "center";
  g.textBaseline = emoji ? "middle" : "alphabetic";
  const base = emoji ? 0.5 : 0.5 + caps.actualBoundingBoxAscent / lh / 2;
  lines.forEach((l, i) => g.fillText(l, c.width / 2, pad + lh * (i + base)));
  // Letters read best as a flat plate with a sharp edge: a ramp as narrow as
  // a stroke stretches the pattern into streaks, and a low plate keeps the
  // echoes of each letter faint. An emoji is rounder, with its own lights
  // and darks in relief.
  const rgba = g.getImageData(0, 0, c.width, c.height).data;
  const map = cushion(rgba, c.width, c.height, emoji ? px * 0.16 : 1, emoji ? 0.14 : 0, emoji ? 0.3 : 0.4);
  if (!emoji) for (let i = 0; i < map.depth.length; i++) map.depth[i] = map.depth[i] && 0.4;
  // The margin around the glyphs stays out of the fit.
  sources.textMap = crop(map);
  render();
}
