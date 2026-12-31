// The punch, and the ball of energy that it throws over the stage.

import { BLUES, paint, shed, type Spark } from "../fireball";
import { play } from "./controls";
import { render, stage } from "./stage";
import { $, drag, s } from "./state";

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
      [s.yaw, s.pitch] = [drag.from[2], drag.from[3]];
      render();
    }
    fire();
  }
});
