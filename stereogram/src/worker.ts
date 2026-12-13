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
}

export interface Done {
  id: number;
  width: number;
  height: number;
  image: Uint8ClampedArray;
  depth: Uint8ClampedArray;
}

const shapes = new Map<string, DepthMap>();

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
    const t = tile(job.style, PALETTES[job.palette], period, height, job.seed, job.picture);
    const image = stereogram(depth, width, height, t, { period, mu: job.mu, cross: job.cross, oversample: job.draft ? 1 : 3, guides: !job.draft && job.guides });
    const gray = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < depth.length; i++) {
      const v = depth[i] * 255;
      gray[i * 4] = gray[i * 4 + 1] = gray[i * 4 + 2] = v;
      gray[i * 4 + 3] = 255;
    }
    const done: Done = { id: job.id, width, height, image, depth: gray };
    (self as unknown as Worker).postMessage(done, [image.buffer, gray.buffer]);
  }, 0);
};
