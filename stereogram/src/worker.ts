// Renders a stereogram off the page: the depth map of the subject, the tile
// of the pattern, and the image.

import { fit, type DepthMap } from "./depth";
import { PALETTES, tile, type Picture, type Style } from "./patterns";
import { shapeDepth } from "./shapes";
import { stereogram } from "./stereo";

export type Subject =
  | { kind: "shape"; name: string; yaw: number; pitch: number }
  | { kind: "map"; map: DepthMap; cover: boolean; fill: number };

export interface Job {
  id: number;
  width: number;
  height: number;
  subject: Subject;
  style: Style;
  palette: string;
  seed: number;
  mu: number;
  cross: boolean;
  guides: boolean;
  draft: boolean;
  picture?: Picture;
  pictureKey?: string; // the same for the same picture
}

// A draft gives its pixels, to draw at once; a full job its PNG, encoded
// here, and its depth map, one byte a pixel, for the page to draw on demand.
export type Done =
  | { id: number; width: number; height: number; draft: true; image: Uint8ClampedArray }
  | { id: number; width: number; height: number; draft: false; png: Blob; depth: Uint8ClampedArray };

const shapes = new Map<string, DepthMap>();
// The tile of the last pattern: a change of the depth or the subject keeps it.
let tiled: { key: string; tile: Uint8Array } | null = null;

function subjectMap(s: Subject, draft: boolean): { map: DepthMap; cover: boolean; fill: number } {
  if (s.kind === "map") return s;
  const n = draft ? 256 : 640;
  const key = `${s.name} ${s.yaw.toFixed(3)} ${s.pitch.toFixed(3)} ${n}`;
  let map = shapes.get(key);
  if (!map) {
    map = { w: n, h: n, depth: shapeDepth(s.name, n, s.yaw, s.pitch) };
    if (shapes.size > 24) shapes.clear();
    shapes.set(key, map);
  }
  return { map, cover: false, fill: 0.86 };
}

// The period is the far separation: about a seventh of the width of a
// portrait image and a ninth of a landscape one.
const periodOf = (width: number, height: number) => Math.round(width / (width > height ? 9 : 7));

let last = 0;
self.onmessage = (e: MessageEvent<Job>) => {
  const job = e.data;
  last = job.id;
  // A draft of a later job may already wait in the queue: the newest wins.
  setTimeout(() => {
    if (job.id !== last) return;
    const { width, height } = job;
    const { map, cover, fill } = subjectMap(job.subject, job.draft);
    const depth = fit(map, width, height, cover, fill);
    const period = periodOf(width, height);
    const key = [job.style, job.palette, period, height, job.seed, job.style === "foto" ? job.pictureKey : ""].join(" ");
    if (tiled?.key !== key) tiled = { key, tile: tile(job.style, PALETTES[job.palette], period, height, job.seed, job.picture) };
    const image = stereogram(depth, width, height, tiled.tile, { period, mu: job.mu, cross: job.cross, oversample: job.draft ? 1 : 3, guides: !job.draft && job.guides });
    const post = (self as unknown as Worker).postMessage.bind(self);
    if (job.draft) {
      post({ id: job.id, width, height, draft: true, image } satisfies Done, [image.buffer]);
      return;
    }
    const gray = new Uint8ClampedArray(width * height);
    for (let i = 0; i < depth.length; i++) gray[i] = depth[i] * 255;
    const canvas = new OffscreenCanvas(width, height);
    canvas.getContext("2d")!.putImageData(new ImageData(image as Uint8ClampedArray<ArrayBuffer>, width, height), 0, 0);
    canvas.convertToBlob({ type: "image/png" }).then((png) => {
      if (job.id === last) post({ id: job.id, width, height, draft: false, png, depth: gray } satisfies Done, [gray.buffer]);
    });
  }, 0);
};
