// The stage: the worker that renders the subject, and the images that it gives.

import { relief } from "../depth";
import type { Done, Job, Subject } from "../worker";
import { $, phone, s, save, sizeOf, sources } from "./state";

declare const WORKER: string; // the bundle of worker.ts, put in by the build

function subject(): Subject | null {
  if (s.mode === "forma") return { kind: "shape", name: s.shape, yaw: s.yaw, pitch: s.pitch };
  if (s.mode === "scritta") return sources.textMap && { kind: "map", map: sources.textMap, cover: false, fill: 0.92 };
  const { photo } = sources;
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
export const onFull = (then: () => void) => {
  afterFull = then;
};

// The period is the far separation: about a seventh of the width of a
// portrait image and a ninth of a landscape one. On a computer screen it is
// at most 3 cm, at 96 CSS pixels to the inch: a ninth of a large monitor is
// wider than the eyes are apart, and the eyes cannot diverge to it.
function periodOf(width: number, height: number): number {
  const share = width / (width > height ? 9 : 7);
  if (s.size !== "schermo" || phone) return Math.round(share);
  return Math.round(Math.min(share, ((3 / 2.54) * 96 * width) / screen.width));
}

export function render(draft = false) {
  save();
  const sub = subject();
  if (!sub) return;
  let [width, height] = sizeOf(s.size);
  let period = periodOf(width, height);
  if (draft) {
    const k = 900 / Math.max(width, height);
    period = Math.round(period * k);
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
    period,
    picture: s.style === "foto" ? sources.photo?.picture : undefined,
    pictureKey: sources.photo?.url,
  };
  wanted = job.id;
  worker.postMessage(job);
}

export const stage = $("stage");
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
export const latest = () => (pngId === wanted && png ? Promise.resolve(png) : new Promise<Blob>((ok) => waiting.push(ok)));

export const toCanvas = (rgba: Uint8ClampedArray, w: number, h: number, c = document.createElement("canvas")) => {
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
