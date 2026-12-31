// The photo that the user picks or drops, and its depth.

import { placeMode, showMode } from "./mode";
import { dropZone, model } from "./model";
import { onFull, render, stage } from "./stage";
import { $, s, sources } from "./state";
import { refreshStyles } from "./style";

declare const ort: any;

const pick = $<HTMLInputElement>("file");
const thumb = $<HTMLImageElement>("thumb");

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
    sources.photo = { raw, w, h, url, picture, gray: true };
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
    sources.photo = { raw: Float32Array.from(out.data as Float32Array), w: ow, h: oh, url, picture, gray: false };
  } catch {
    return fail("Non riesco a leggere la profondità di questa foto.");
  }
  refreshStyles();
  // The new subject shows its depth for a moment, then the stereogram.
  onFull(() => {
    stage.classList.add("peeking");
    setTimeout(() => stage.classList.remove("peeking"), 900);
  });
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
