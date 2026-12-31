// The model that gives the depth of a photo.

import { $ } from "./state";

declare const ort: any;

export const dropZone = $("drop");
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
// ONNX Runtime in WebAssembly. The first load shows the bytes received on
// the ring while a photo waits for it. The browser keeps the model in Cache
// Storage, where it can, so that it downloads once per device.
const MODEL = "model/depth.onnx";
export function model() {
  session ??= (async () => {
    const base = new URL(".", location.href).href;
    await loadScript(base + "ort/ort.wasm.min.js");
    ort.env.wasm.wasmPaths = base + "ort/";
    ort.env.wasm.numThreads = 1;
    dropZone.classList.add("loading");
    const cache = await caches.open("stereogramma").catch(() => null);
    let res = await cache?.match(base + MODEL);
    if (!res) {
      res = await fetch(base + MODEL);
      if (res.ok) cache?.put(base + MODEL, res.clone()).catch(() => {});
    }
    if (!res.ok || !res.body) throw new Error(String(res.status));
    const size = Number(res.headers.get("content-length")) || 27e6;
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      got += value.length;
      ring.style.setProperty("--p", String(Math.min(got / size, 1)));
    }
    dropZone.classList.remove("loading");
    const bytes = new Uint8Array(got);
    let at = 0;
    for (const c of chunks) {
      bytes.set(c, at);
      at += c.length;
    }
    return ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] });
  })();
  session.catch(() => (session = null));
  return session;
}
