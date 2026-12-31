// The page: the subject, the pattern and the viewing chosen in the panel,
// and the stereogram on the stage.

// The punch listens to the stage before the drag that turns the shape.
import "./main/punch";
import { alarm } from "./main/shape";
import "./main/photo";
import { chips, play, segmented } from "./main/controls";
import { latest, render, stage } from "./main/stage";
import { $, drag, phone, s, type Size } from "./main/state";
import { refreshStyles } from "./main/style";
import { makeText } from "./main/text";

const EMOJI = ["🐕", "🦊", "🐂", "🃏", "🐉", "🌸", "⛩️", "👾", "🕹️", "🚀", "📈", "🐬", "🦋", "🤸", "🥷", "🍜"];

// Text and emoji
const text = $<HTMLTextAreaElement>("text");
text.value = s.text;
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

// Viewing, depth, size
segmented("view", () => (s.cross ? "x" : "p"), (v) => {
  s.cross = v === "x";
  render();
});
const mu = $<HTMLInputElement>("mu");
mu.value = String(s.mu);
mu.addEventListener("input", () => {
  s.mu = Number(mu.value);
  drag.dragging = true;
  render(true);
});
mu.addEventListener("change", () => {
  drag.dragging = false;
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
const failed = $("failed");
// On a phone the image goes to the share sheet, which saves it to the
// photos; elsewhere it downloads as a file.
saveButton.onclick = async () => {
  failed.hidden = true;
  try {
    const blob = await latest();
    const file = new File([blob], name(), { type: "image/png" });
    // A share that the browser refuses, as after a long wait for the image,
    // falls back to the download.
    const shared =
      phone && navigator.canShare?.({ files: [file] })
        ? await navigator.share({ files: [file] }).then(
            () => true,
            (e: Error) => (e.name === "AbortError" ? null : false),
          )
        : false;
    if (shared === null) return;
    if (!shared) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name();
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    }
    play(saveButton, "done");
  } catch {
    failed.hidden = false;
  }
};
saveButton.addEventListener("animationend", () => saveButton.classList.remove("done"));

if (s.mode === "scritta") makeText();
else render();
