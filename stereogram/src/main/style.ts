// The styles and the palettes of the pattern.

import { PALETTES, STYLES, tile, type Style } from "../patterns";
import { chips } from "./controls";
import { render, toCanvas } from "./stage";
import { s, sources } from "./state";

let styleChips: ReturnType<typeof chips>;
export function refreshStyles() {
  const styles = STYLES.filter((x) => x !== "foto" || sources.photo);
  if (s.style === "foto" && !sources.photo) s.style = "coriandoli";
  styleChips = chips("styles", styles, () => s.style, (v) => {
    s.style = v as Style;
    render();
  }, (c, v) => {
    const t = tile(v as Style, PALETTES[s.palette], 56, 56, s.seed, sources.photo?.picture);
    const rgba = new Uint8ClampedArray(56 * 56 * 4);
    for (let i = 0; i < 56 * 56; i++) rgba.set([t[i * 3], t[i * 3 + 1], t[i * 3 + 2], 255], i * 4);
    toCanvas(rgba, 56, 56, c as HTMLCanvasElement);
  });
}
refreshStyles();
chips("palettes", Object.keys(PALETTES), () => s.palette, (v) => {
  s.palette = v;
  refreshStyles();
  render();
}, (b, v) => {
  b.style.background = `linear-gradient(90deg, ${PALETTES[v].map((c, i, a) => `#${c} ${(i / a.length) * 100}% ${((i + 1) / a.length) * 100}%`).join(", ")})`;
}, false);
