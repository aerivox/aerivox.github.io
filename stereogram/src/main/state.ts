// What the parts of the page share: the settings, the photo and the text on the
// stage, and the drag that turns the shape.

import type { DepthMap } from "../depth";
import { PALETTES, type Picture, type Style } from "../patterns";
import { SHAPES } from "../shapes";

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export type Mode = "forma" | "scritta" | "foto";
export type Size = "schermo" | "telefono" | "quadrato" | "a4";

interface Settings {
  mode: Mode;
  shape: string;
  yaw: number;
  pitch: number;
  text: string;
  style: Style;
  palette: string;
  cross: boolean;
  mu: number;
  size: Size;
  guides: boolean;
  seed: number;
  subject: boolean;
  unlocked: boolean;
}

const KEY = "stereogram";
export const s: Settings = {
  mode: "forma",
  shape: "volpino",
  yaw: 0,
  pitch: 0,
  text: "Bullish",
  style: "coriandoli",
  palette: "rosso",
  cross: false,
  mu: 0.3,
  size: "schermo",
  guides: true,
  seed: 7,
  subject: true,
  unlocked: false,
};
try {
  Object.assign(s, JSON.parse(localStorage.getItem(KEY) || "{}"));
} catch {}
if (s.style === "foto") s.style = "coriandoli";
if (!PALETTES[s.palette]) s.palette = "rosso";
if (!SHAPES[s.shape]) s.shape = "volpino";
export const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {}
};

// On a phone the screen is already the size of a phone.
export const phone = matchMedia("(pointer: coarse) and (max-width: 600px)").matches;
if (phone && s.size === "telefono") s.size = "schermo";
document.querySelector<HTMLElement>('#sizes [data-v="telefono"]')!.hidden = phone;

export function sizeOf(size: Size): [number, number] {
  if (size === "telefono") return [1206, 2622];
  if (size === "quadrato") return [1600, 1600];
  if (size === "a4") return [2480, 3508];
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let w = Math.round(screen.width * dpr), h = Math.round(screen.height * dpr);
  const k = Math.min(1, 2560 / Math.max(w, h));
  return [Math.round(w * k), Math.round(h * k)];
}

// The photo, its depth, and the small copy that the pattern foto repeats; and
// the depth of the text.
export const sources: {
  photo: { raw: Float32Array; w: number; h: number; url: string; picture: Picture; gray: boolean } | null;
  textMap: DepthMap | null;
} = { photo: null, textMap: null };

// The pointer and the angles of the shape where the drag began.
export const drag: { dragging: boolean; from: [number, number, number, number] } = { dragging: false, from: [0, 0, 0, 0] };
