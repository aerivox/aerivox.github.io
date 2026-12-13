// The page: the subject, the pattern and the viewing chosen in the panel,
// and the stereogram on the stage.

import { cushion, relief, type DepthMap } from "./depth";
import { BLUES, paint, shed, type Spark } from "./fireball";
import { PALETTES, STYLES, tile, type Picture, type Style } from "./patterns";
import { SHAPES, shapeDepth } from "./shapes";
import type { Done, Job, Subject } from "./worker";

declare const WORKER: string; // the bundle of worker.ts, put in by the build
declare const ort: any;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

type Mode = "forma" | "scritta" | "foto";
type Size = "schermo" | "telefono" | "quadrato" | "a4";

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
const s: Settings = {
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
const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {}
};

const EMOJI = ["🐕", "🦊", "🐂", "🃏", "🐉", "🌸", "⛩️", "👾", "🕹️", "🚀", "📈", "🐬", "🦋", "🤸", "🥷", "🍜"];

// The shapes in the order of the panel; allarme waits for the code of the
// old games.
const ORDER = ["volpino", "toro", "carta", "moneta", "cuore", "stella", "sfera", "ciambella", "cubo", "anelli", "ottaedro", "onde"];
const shapeNames = () => (s.unlocked ? ["allarme", ...ORDER] : ORDER);

// On a phone the screen is already the size of a phone.
const phone = matchMedia("(pointer: coarse) and (max-width: 600px)").matches;
if (phone && s.size === "telefono") s.size = "schermo";
document.querySelector<HTMLElement>('#sizes [data-v="telefono"]')!.hidden = phone;

function sizeOf(size: Size): [number, number] {
  if (size === "telefono") return [1206, 2622];
  if (size === "quadrato") return [1600, 1600];
  if (size === "a4") return [2480, 3508];
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let w = Math.round(screen.width * dpr), h = Math.round(screen.height * dpr);
  const k = Math.min(1, 2560 / Math.max(w, h));
  return [Math.round(w * k), Math.round(h * k)];
}

// The photo, its depth, and the small copy that the pattern foto repeats.
let photo: { raw: Float32Array; w: number; h: number; url: string; picture: Picture; gray: boolean } | null = null;
let textMap: DepthMap | null = null;

function subject(): Subject | null {
  if (s.mode === "forma") return { kind: "shape", name: s.shape, yaw: s.yaw, pitch: s.pitch };
  if (s.mode === "scritta") return textMap && { kind: "map", map: textMap, cover: false, fill: 0.92 };
  if (!photo) return null;
  if (photo.gray) return { kind: "map", map: { w: photo.w, h: photo.h, depth: photo.raw }, cover: true, fill: 1 };
  return { kind: "map", map: relief(photo.raw, photo.w, photo.h, s.subject), cover: !s.subject, fill: 0.92 };
}

// The worker, and the jobs in flight: a draft follows a drag, a full job
// gives the image.
const worker = new Worker(URL.createObjectURL(new Blob([WORKER], { type: "text/javascript" })));
let jobs = 0;
let wanted = 0;
let afterFull: (() => void) | null = null;

function render(draft = false) {
  save();
  const sub = subject();
  if (!sub) return;
  let [width, height] = sizeOf(s.size);
  if (draft) {
    const k = 900 / Math.max(width, height);
    width = Math.round(width * k);
    height = Math.round(height * k);
  }
  const job: Job = {
    id: ++jobs,
    width,
    height,
    subject: sub,
    style: s.style,
    palette: s.palette,
    seed: s.seed,
    mu: s.mu,
    cross: s.cross,
    guides: s.guides,
    draft,
    picture: s.style === "foto" ? photo?.picture : undefined,
    pictureKey: photo?.url,
  };
  wanted = job.id;
  worker.postMessage(job);
}

const stage = $("stage");
const live = $<HTMLCanvasElement>("live");
const shown = [$<HTMLImageElement>("a"), $<HTMLImageElement>("b")];
const peek = $<HTMLCanvasElement>("peek");
// The depth map of the image on the stage, drawn on the peek only when shown.
let depthOf: { id: number; width: number; height: number; gray: Uint8ClampedArray } | null = null;
let drawn = 0;
new MutationObserver(() => {
  if (!stage.classList.contains("peeking") || !depthOf || drawn === depthOf.id) return;
  const { width, height, gray } = depthOf;
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < gray.length; i++) {
    rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = gray[i];
    rgba[i * 4 + 3] = 255;
  }
  toCanvas(rgba, width, height, peek);
  drawn = depthOf.id;
}).observe(stage, { attributes: true, attributeFilter: ["class"] });
let front = 0;
let png: Blob | null = null;
// The PNG of the job that was last asked for, once the worker gives it.
let pngId = 0;
let waiting: ((b: Blob) => void)[] = [];
const latest = () => (pngId === wanted && png ? Promise.resolve(png) : new Promise<Blob>((ok) => waiting.push(ok)));

const toCanvas = (rgba: Uint8ClampedArray, w: number, h: number, c = document.createElement("canvas")) => {
  c.width = w;
  c.height = h;
  c.getContext("2d")!.putImageData(new ImageData(rgba as Uint8ClampedArray<ArrayBuffer>, w, h), 0, 0);
  return c;
};

worker.onmessage = async (e: MessageEvent<Done>) => {
  const d = e.data;
  if (d.id !== wanted) return;
  stage.style.setProperty("--r", String(d.width / d.height));
  if (d.draft) {
    toCanvas(d.image, d.width, d.height, live);
    stage.classList.add("live");
    return;
  }
  const blob = d.png;
  png = blob;
  pngId = d.id;
  waiting.forEach((ok) => ok(blob));
  waiting = [];
  const next = shown[1 - front];
  const old = next.src;
  next.src = URL.createObjectURL(blob);
  await next.decode().catch(() => {});
  if (d.id !== wanted) return;
  if (old) URL.revokeObjectURL(old);
  depthOf = { id: d.id, width: d.width, height: d.height, gray: d.depth };
  next.classList.add("on");
  shown[front].classList.remove("on");
  front = 1 - front;
  stage.classList.remove("live", "busy");
  afterFull?.();
  afterFull = null;
};

// A segmented control: its buttons carry data-v, and a pill slides under the
// chosen one.
function segmented(id: string, get: () => string, set: (v: string) => void) {
  const el = $(id);
  const pill = document.createElement("i");
  el.prepend(pill);
  const buttons = [...el.querySelectorAll<HTMLButtonElement>("button")];
  const place = () => {
    const b = buttons.find((b) => b.dataset.v === get())!;
    buttons.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    pill.style.width = `${b.offsetWidth}px`;
    pill.style.transform = `translateX(${b.offsetLeft}px)`;
  };
  for (const b of buttons)
    b.onclick = () => {
      set(b.dataset.v!);
      place();
    };
  new ResizeObserver(place).observe(el);
  return place;
}

// A row of chips that each draw a picture of their value.
function chips(id: string, values: readonly string[], get: () => string, set: (v: string) => void, draw: (c: HTMLCanvasElement | HTMLElement, v: string) => void, canvas = true) {
  const el = $(id);
  el.innerHTML = "";
  const buttons = values.map((v) => {
    const b = document.createElement("button");
    b.dataset.v = v;
    b.setAttribute("aria-label", v);
    b.title = v;
    if (canvas) {
      const c = document.createElement("canvas");
      b.append(c);
      draw(c, v);
    } else draw(b, v);
    b.onclick = () => {
      set(v);
      mark();
    };
    el.append(b);
    return b;
  });
  const mark = () => buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === get())));
  mark();
  return { mark, buttons };
}

const gray = (c: HTMLCanvasElement, depth: Float32Array, n: number) => {
  const rgba = new Uint8ClampedArray(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const v = depth[i] ? 40 + depth[i] * 215 : 0;
    rgba.set([v, v, v, depth[i] ? 255 : 0], i * 4);
  }
  toCanvas(rgba, n, n, c);
};

// Mode
const panels = document.querySelectorAll<HTMLElement>("[data-mode]");
const showMode = () => {
  panels.forEach((p) => (p.hidden = p.dataset.mode !== s.mode));
  stage.classList.toggle("turn", s.mode === "forma");
};
const placeMode = segmented("mode", () => s.mode, (v) => {
  s.mode = v as Mode;
  showMode();
  if (s.mode === "foto") model().catch(() => {});
  if (s.mode === "scritta") makeText();
  else render();
});
showMode();

// Shapes
const bang = $("bang");
const play = (el: HTMLElement, cls: string) => {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
};
// A playing card of a random suit, thrown up from the bottom edge
// at a random angle, spinning.
const SUITS = ["♠", "♥", "♦", "♣"];
const throwCard = () => {
  const suit = SUITS[Math.floor(Math.random() * 4)];
  // Each card is its own element, gone once it has flown out of the stage,
  // so that a new throw does not take the card still in the air.
  const card = document.createElement("div");
  card.className = "card";
  card.textContent = suit;
  const x = 15 + Math.random() * 60;
  const tilt = (Math.random() - 0.5) * 70;
  const spin = (Math.random() < 0.5 ? -1 : 1) * (360 + Math.random() * 540);
  card.style.cssText = `--suit:${suit === "♥" || suit === "♦" ? "var(--red)" : "#1c1416"};--x:${x}%;--a0:${tilt}deg;--a1:${tilt + spin}deg;--dx:${Math.tan((tilt * Math.PI) / 180) * 60}cqh`;
  card.addEventListener("animationend", () => card.remove());
  stage.append(card);
};
const shapeChips = () =>
  chips("shapes", shapeNames(), () => s.shape, (v) => {
    s.shape = v;
    s.yaw = SHAPES[v].yaw;
    s.pitch = SHAPES[v].pitch;
    if (v === "carta") throwCard();
    render();
  }, (c, v) => gray(c as HTMLCanvasElement, shapeDepth(v, 72, SHAPES[v].yaw, SHAPES[v].pitch), 72));
shapeChips();

// A quarter circle from down to forward and a punch throws a ball of energy:
// down, right and P on a keyboard, or the same arc drawn on the stage.
// The ball is pixel art on a grid of 64 columns over the stage, drawn only
// while it flies.
const fx = $<HTMLCanvasElement>("fx");
let firing = 0;
const fire = () => {
  const W = 64, H = Math.max(24, Math.round(W / (stage.clientWidth / Math.max(stage.clientHeight, 1))));
  fx.width = W;
  fx.height = H;
  const g = fx.getContext("2d")!;
  const start = performance.now();
  const sparks: Spark[] = [];
  const run = ++firing;
  play(stage, "recoil");
  const frame = (now: number) => {
    if (run !== firing) return;
    const t = now - start;
    g.clearRect(0, 0, W, H);
    if (t < 220) {
      // The flash of the throw.
      g.fillStyle = `rgba(190,230,255,${0.6 * (1 - t / 220)})`;
      g.fillRect(0, 0, W, H);
    }
    shed(t, W, H, sparks);
    paint(t, W, H, sparks, (x, y, c) => {
      g.fillStyle = BLUES[c];
      g.fillRect(x, y, 1, 1);
    });
    if (t < 1500) requestAnimationFrame(frame);
    else g.clearRect(0, 0, W, H);
  };
  requestAnimationFrame(frame);
};
// The timing is that of the arcade game at 60 frames a second: each input
// within 15 frames of the one before, the punch within 10 frames of forward.
const FRAME = 1000 / 60;
let arc: string[] = [];
let arcAt = 0;
document.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
  const key = e.key.toLowerCase();
  if (performance.now() - arcAt > (key === "p" ? 10 : 15) * FRAME) arc = [];
  arcAt = performance.now();
  arc.push(key);
  const n = arc.length;
  if (n >= 3 && arc[n - 1] === "p" && arc[n - 2] === "arrowright" && arc.slice(0, n - 2).includes("arrowdown")) {
    arc = [];
    fire();
  }
});
let path: [number, number, number][] = [];
stage.addEventListener("pointerdown", (e) => (path = [[e.clientX, e.clientY, e.timeStamp]]));
stage.addEventListener("pointermove", (e) => path.length && path.push([e.clientX, e.clientY, e.timeStamp]));
stage.addEventListener("pointerup", () => {
  // The arc goes down to its corner, the point furthest down and back, then
  // forward, within 30 frames: down more than across before the corner, and
  // across more than up or down after it. A shape turned by the arc turns
  // back.
  const p = path;
  path = [];
  if (p.length < 4 || p[p.length - 1][2] - p[0][2] > 30 * FRAME) return;
  const low = p.reduce((m, q) => (q[1] - q[0] > m[1] - m[0] ? q : m));
  const [a, c] = [p[0], p[p.length - 1]];
  const span = Math.max(stage.clientWidth, 1) * 0.06;
  const down = low[1] - a[1], forward = c[0] - low[0];
  if (down > span && Math.abs(low[0] - a[0]) < down * 1.5 && forward > span && Math.abs(c[1] - low[1]) < forward) {
    if (s.mode === "forma") {
      [s.yaw, s.pitch] = [from[2], from[3]];
      render();
    }
    fire();
  }
});

// Up up down down left right left right B A.
const CODE = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
let typed = 0;
document.addEventListener("keydown", (e) => {
  typed = e.key === CODE[typed] ? typed + 1 : e.key === CODE[0] ? 1 : 0;
  if (typed < CODE.length) return;
  typed = 0;
  alarm();
});
// The hidden shape: the code above, or !!! typed in the text.
function alarm() {
  s.unlocked = true;
  s.mode = "forma";
  s.shape = "allarme";
  s.yaw = s.pitch = 0;
  placeMode();
  showMode();
  shapeChips();
  play(bang, "pop");
  render();
}

// Dragging the stage turns the shape.
let dragging = false;
let from: [number, number, number, number] = [0, 0, 0, 0];
stage.addEventListener("pointerdown", (e) => {
  if (s.mode !== "forma") return;
  dragging = true;
  stage.setPointerCapture(e.pointerId);
  from = [e.clientX, e.clientY, s.yaw, s.pitch];
});
stage.addEventListener("pointermove", (e) => {
  if (!dragging) return;
  const k = 3.2 / Math.max(stage.clientWidth, 1);
  s.yaw = from[2] + (e.clientX - from[0]) * k;
  s.pitch = Math.min(Math.max(from[3] + (e.clientY - from[1]) * k, -1.5), 1.5);
  render(true);
});
const drop = () => {
  if (!dragging) return;
  dragging = false;
  render();
};
stage.addEventListener("pointerup", (e) => {
  // A tap on the card throws another one.
  if (dragging && s.shape === "carta" && Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 6) throwCard();
  drop();
});
stage.addEventListener("pointercancel", drop);

// Text and emoji
const text = $<HTMLTextAreaElement>("text");
text.value = s.text;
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
async function makeText() {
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
  textMap = trim(map);
  render();
}
function trim(m: DepthMap): DepthMap {
  let x0 = m.w, y0 = m.h, x1 = 0, y1 = 0;
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; x++)
      if (m.depth[y * m.w + x]) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  if (x1 < x0) return m;
  // A margin of 6% keeps the feather of the fit off the glyphs.
  const pad = Math.ceil(Math.max(x1 - x0, y1 - y0) * 0.06);
  const w = x1 - x0 + 1 + pad * 2, h = y1 - y0 + 1 + pad * 2;
  const depth = new Float32Array(w * h);
  for (let y = y0; y <= y1; y++) depth.set(m.depth.subarray(y * m.w + x0, y * m.w + x1 + 1), (y - y0 + pad) * w + pad);
  return { w, h, depth };
}
let typing = 0;
text.addEventListener("input", () => {
  s.text = text.value;
  if (s.text.includes("!!!")) {
    text.value = s.text = s.text.replace(/!!!+/g, "").trim() || "Bullish";
    text.blur();
    alarm();
    return;
  }
  clearTimeout(typing);
  typing = window.setTimeout(makeText, 180);
});
chips("emoji", EMOJI, () => "", (v) => {
  text.value = s.text = v;
  makeText();
}, (b, v) => (b.textContent = v), false);

// Photo
const pick = $<HTMLInputElement>("file");
const dropZone = $("drop");
const thumb = $<HTMLImageElement>("thumb");
const ring = $("ring");
let session: Promise<any> | null = null;

function loadScript(src: string) {
  return new Promise<void>((ok, fail) => {
    const el = document.createElement("script");
    el.src = src;
    el.onload = () => ok();
    el.onerror = fail;
    document.head.append(el);
  });
}

// The model of Depth Anything V2 Small, quantized to 8 bits
// (onnx-community/depth-anything-v2-small, onnx/model_quantized.onnx), on
// ONNX Runtime in WebAssembly. The page serves it as base64 text in two parts,
// as the host serves no .onnx file. The first load shows the bytes received
// on the ring while a photo waits for it. The browser keeps the parts in
// Cache Storage, where it can, so that they download once per device.
const PARTS = ["model/depth.1.txt", "model/depth.2.txt"];
const SIZE = 36345068;
function model() {
  session ??= (async () => {
    const base = new URL(".", location.href).href;
    await loadScript(base + "ort/ort.wasm.min.js");
    ort.env.wasm.wasmPaths = base + "ort/";
    ort.env.wasm.numThreads = 1;
    dropZone.classList.add("loading");
    let got = 0;
    const cache = await caches.open("stereogramma").catch(() => null);
    const texts = await Promise.all(
      PARTS.map(async (part) => {
        let res = await cache?.match(base + part);
        if (!res) {
          res = await fetch(base + part);
          if (res.ok) cache?.put(base + part, res.clone()).catch(() => {});
        }
        if (!res.ok || !res.body) throw new Error(String(res.status));
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        let text = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          text += value;
          got += value.length;
          ring.style.setProperty("--p", String(Math.min(got / SIZE, 1)));
        }
        return text;
      }),
    );
    dropZone.classList.remove("loading");
    const binary = atob(texts.join(""));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] });
  })();
  session.catch(() => (session = null));
  return session;
}

const MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225];

const problem = $("problem");
function fail(text: string) {
  stage.classList.remove("busy");
  dropZone.classList.remove("loading", "has");
  problem.textContent = text;
  problem.hidden = false;
}

async function usePhoto(file: File) {
  problem.hidden = true;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return fail("Questa foto non si apre: prova un JPEG o un PNG.");
  const url = URL.createObjectURL(file);
  thumb.src = url;
  dropZone.classList.add("has");
  // The short side at 518 pixels, each side a multiple of 14, as the model
  // was trained; the long side at most twice that.
  const k = 518 / Math.min(bitmap.width, bitmap.height);
  const w = Math.min(1036, Math.max(14, Math.round((bitmap.width * k) / 14) * 14));
  const h = Math.min(1036, Math.max(14, Math.round((bitmap.height * k) / 14) * 14));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(bitmap, 0, 0, w, h);
  const px = g.getImageData(0, 0, w, h).data;
  // The small copy for the pattern foto.
  const pw = 320, ph = Math.max(1, Math.round((bitmap.height * pw) / bitmap.width));
  const pc = document.createElement("canvas");
  pc.width = pw;
  pc.height = ph;
  const pg = pc.getContext("2d", { willReadFrequently: true })!;
  pg.drawImage(bitmap, 0, 0, pw, ph);
  const pd = pg.getImageData(0, 0, pw, ph).data;
  const prgb = new Uint8Array(pw * ph * 3);
  for (let i = 0; i < pw * ph; i++) prgb.set([pd[i * 4], pd[i * 4 + 1], pd[i * 4 + 2]], i * 3);
  const picture = { w: pw, h: ph, rgb: prgb };

  // An image whose three channels are equal is already a depth map.
  let spread = 0;
  for (let i = 0; i < w * h; i += 7) spread += Math.abs(px[i * 4] - px[i * 4 + 1]) + Math.abs(px[i * 4 + 1] - px[i * 4 + 2]);
  if (spread / (w * h / 7) < 2) {
    const raw = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) raw[i] = px[i * 4] / 255;
    photo = { raw, w, h, url, picture, gray: true };
    refreshStyles();
    render();
    return;
  }

  stage.style.setProperty("--photo", `url("${url}")`);
  stage.classList.add("busy");
  // A failed download is tried once more before it is an error.
  const sess = await model().catch(() => model()).catch(() => null);
  if (!sess) return fail("Il modello della profondità non si è scaricato: controlla la connessione e riprova.");
  try {
    const input = new Float32Array(3 * w * h);
    for (let i = 0; i < w * h; i++)
      for (let ch = 0; ch < 3; ch++) input[ch * w * h + i] = (px[i * 4 + ch] / 255 - MEAN[ch]) / STD[ch];
    const feeds = { [sess.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, h, w]) };
    const out = (await sess.run(feeds))[sess.outputNames[0]];
    const [oh, ow] = out.dims.slice(-2);
    photo = { raw: Float32Array.from(out.data as Float32Array), w: ow, h: oh, url, picture, gray: false };
  } catch {
    return fail("Non riesco a leggere la profondità di questa foto.");
  }
  refreshStyles();
  // The new subject shows its depth for a moment, then the stereogram.
  afterFull = () => {
    stage.classList.add("peeking");
    setTimeout(() => stage.classList.remove("peeking"), 900);
  };
  render();
}
pick.addEventListener("change", () => pick.files?.[0] && usePhoto(pick.files[0]));
for (const t of ["dragenter", "dragover"])
  document.addEventListener(t, (e) => {
    e.preventDefault();
    dropZone.classList.add("over");
  });
document.addEventListener("dragleave", (e) => {
  if (!e.relatedTarget) dropZone.classList.remove("over");
});
document.addEventListener("drop", (e) => {
  e.preventDefault();
  dropZone.classList.remove("over");
  const f = e.dataTransfer?.files[0];
  if (f && f.type.startsWith("image/")) {
    s.mode = "foto";
    placeMode();
    showMode();
    usePhoto(f);
  }
});
const subjectBox = $<HTMLInputElement>("subject");
subjectBox.checked = s.subject;
subjectBox.onchange = () => {
  s.subject = subjectBox.checked;
  render();
};

// Styles and palettes
let styleChips: ReturnType<typeof chips>;
function refreshStyles() {
  const styles = STYLES.filter((x) => x !== "foto" || photo);
  if (s.style === "foto" && !photo) s.style = "coriandoli";
  styleChips = chips("styles", styles, () => s.style, (v) => {
    s.style = v as Style;
    render();
  }, (c, v) => {
    const t = tile(v as Style, PALETTES[s.palette], 56, 56, s.seed, photo?.picture);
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

// Viewing, depth, size
segmented("view", () => (s.cross ? "x" : "p"), (v) => {
  s.cross = v === "x";
  render();
});
const mu = $<HTMLInputElement>("mu");
mu.value = String(s.mu);
mu.addEventListener("input", () => {
  s.mu = Number(mu.value);
  dragging = true;
  render(true);
});
mu.addEventListener("change", () => {
  dragging = false;
  render();
});
segmented("sizes", () => s.size, (v) => {
  s.size = v as Size;
  if (s.mode === "scritta") makeText();
  else render();
});

// Actions
const dice = $("dice");
dice.onclick = () => {
  s.seed = (Math.random() * 2 ** 31) | 0;
  dice.firstElementChild!.animate([{ transform: "rotate(0)" }, { transform: "rotate(1turn)" }], { duration: 520, easing: "cubic-bezier(.3,1.4,.5,1)" });
  refreshStyles();
  render();
};
const guides = $("guides");
guides.setAttribute("aria-pressed", String(s.guides));
guides.onclick = () => {
  s.guides = !s.guides;
  guides.setAttribute("aria-pressed", String(s.guides));
  render();
};
const reveal = $("reveal");
// A tap shows the depth until the next tap; a hold shows it while held.
let pressed = 0;
let wasOn = false;
reveal.addEventListener("pointerdown", () => {
  pressed = performance.now();
  wasOn = stage.classList.contains("peeking");
  stage.classList.add("peeking");
});
reveal.addEventListener("pointerup", () => {
  const held = performance.now() - pressed > 350;
  stage.classList.toggle("peeking", !held && !wasOn);
  reveal.setAttribute("aria-pressed", String(stage.classList.contains("peeking")));
});
reveal.addEventListener("pointercancel", () => stage.classList.remove("peeking"));
reveal.addEventListener("click", (e) => {
  if (e.detail) return;
  stage.classList.toggle("peeking");
  reveal.setAttribute("aria-pressed", String(stage.classList.contains("peeking")));
});

const saveButton = $<HTMLButtonElement>("save");
const name = () => `stereogramma-${s.mode === "forma" ? s.shape : s.mode === "scritta" ? "scritta" : "foto"}.png`;
let downloads: any = null;
const failed = $("failed");
// In the Claude viewer the page saves through its downloads, or else copies to
// the clipboard; on its own page it downloads the file.
const alone = window.top === window;
if (alone) saveButton.dataset.kind = "save";
saveButton.onclick = async () => {
  failed.hidden = true;
  try {
    if (downloads) await downloads.save({ filename: name(), data: await latest() });
    else if (alone) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await latest());
      a.download = name();
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    } else await navigator.clipboard.write([new ClipboardItem({ "image/png": latest() })]);
    play(saveButton, "done");
  } catch {
    failed.hidden = false;
  }
};
saveButton.addEventListener("animationend", () => saveButton.classList.remove("done"));
if (!alone)
  (window as any).claude?.use?.("downloads").then((d: any) => {
    downloads = d;
    saveButton.dataset.kind = d ? "save" : "copy";
  });

if (s.mode === "scritta") makeText();
else render();
