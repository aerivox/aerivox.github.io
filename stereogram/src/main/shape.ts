// The shapes: their chips, the card, the turn by a drag, and the hidden shape.

import { SHAPES, shapeDepth } from "../shapes";
import { chips, play } from "./controls";
import { placeMode, showMode } from "./mode";
import { render, stage, toCanvas } from "./stage";
import { $, drag, s } from "./state";

// The shapes in the order of the panel; allarme waits for the code of the
// old games.
const ORDER = ["volpino", "toro", "carta", "moneta", "cuore", "stella", "sfera", "ciambella", "cubo", "anelli", "ottaedro", "onde"];
const shapeNames = () => (s.unlocked ? ["allarme", ...ORDER] : ORDER);

const gray = (c: HTMLCanvasElement, depth: Float32Array, n: number) => {
  const rgba = new Uint8ClampedArray(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const v = depth[i] ? 40 + depth[i] * 215 : 0;
    rgba.set([v, v, v, depth[i] ? 255 : 0], i * 4);
  }
  toCanvas(rgba, n, n, c);
};

const bang = $("bang");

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
export function alarm() {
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
stage.addEventListener("pointerdown", (e) => {
  if (s.mode !== "forma") return;
  drag.dragging = true;
  stage.setPointerCapture(e.pointerId);
  drag.from = [e.clientX, e.clientY, s.yaw, s.pitch];
});
stage.addEventListener("pointermove", (e) => {
  if (!drag.dragging) return;
  const k = 3.2 / Math.max(stage.clientWidth, 1);
  s.yaw = drag.from[2] + (e.clientX - drag.from[0]) * k;
  s.pitch = Math.min(Math.max(drag.from[3] + (e.clientY - drag.from[1]) * k, -1.5), 1.5);
  render(true);
});
const drop = () => {
  if (!drag.dragging) return;
  drag.dragging = false;
  render();
};
stage.addEventListener("pointerup", (e) => {
  // A tap on the card throws another one.
  if (drag.dragging && s.shape === "carta" && Math.hypot(e.clientX - drag.from[0], e.clientY - drag.from[1]) < 6) throwCard();
  drop();
});
stage.addEventListener("pointercancel", drop);
