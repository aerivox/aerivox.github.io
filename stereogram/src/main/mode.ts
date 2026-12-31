// The mode: a shape, a text or a photo.

import { segmented } from "./controls";
import { model } from "./model";
import { render, stage } from "./stage";
import { s, type Mode } from "./state";
import { makeText } from "./text";

const panels = document.querySelectorAll<HTMLElement>("[data-mode]");
export const showMode = () => {
  panels.forEach((p) => (p.hidden = p.dataset.mode !== s.mode));
  stage.classList.toggle("turn", s.mode === "forma");
};
export const placeMode = segmented("mode", () => s.mode, (v) => {
  s.mode = v as Mode;
  showMode();
  if (s.mode === "foto") model().catch(() => {});
  if (s.mode === "scritta") makeText();
  else render();
});
showMode();
