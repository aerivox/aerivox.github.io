// The controls of the panel, and the animation of an element.

import { $ } from "./state";

// A segmented control: its buttons carry data-v, and a pill slides under the
// chosen one.
export function segmented(id: string, get: () => string, set: (v: string) => void) {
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
export function chips(id: string, values: readonly string[], get: () => string, set: (v: string) => void, draw: (c: HTMLCanvasElement | HTMLElement, v: string) => void, canvas = true) {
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

export const play = (el: HTMLElement, cls: string) => {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
};
