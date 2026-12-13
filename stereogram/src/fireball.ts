// A ball of energy in pixel art, on a grid of w x h cells: a round head with a
// white core, and behind it a flame that tapers into three tongues curling
// with time. paint calls put for each cell, with an index of BLUES: 0 the
// dark outline, 4 the white core.

export const BLUES = ["#0b1a66", "#1747e0", "#2f8cff", "#9ee0ff", "#ffffff"];

export interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

// t is the time since the throw, in ms: a charge of 13 frames at the left edge,
// then a flight of 1100 ms at a steady speed that ends past the right edge.
export function ballAt(t: number, w: number): { x: number; scale: number } {
  const charge = Math.min(t / 217, 1);
  const fly = Math.min(Math.max(0, (t - 217) / 1100), 1);
  return { x: 9 + (w + 50) * fly, scale: charge * (1 + 0.08 * Math.sin(t / 28)) };
}

export function paint(t: number, w: number, h: number, sparks: Spark[], put: (x: number, y: number, c: number) => void) {
  const { x: cx, scale } = ballAt(t, w);
  const cy = h * 0.55;
  const R = 7 * scale;
  const L = 22 * scale;
  if (R < 0.5) return;
  for (const p of sparks) if (p.life > 0) put(Math.round(p.x), Math.round(p.y), Math.min(4, 1 + Math.floor(p.life * 3.5)));
  for (let y = Math.floor(cy - R - 2); y <= cy + R + 2; y++)
    for (let x = Math.floor(cx - R - L); x <= cx + R + 1; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      let d: number;
      if (dx >= 0) d = Math.hypot(dx * 1.05, dy) / R;
      else {
        // The flame: a half height that narrows to the end of the tail, cut
        // into tongues by a wave across it that travels back.
        const u = -dx / L;
        if (u >= 1) continue;
        const wave = 0.5 + 0.5 * Math.abs(Math.cos((dy / R) * Math.PI * 1.25 + t / 40 + u * 5));
        const half = R * 1.1 * (1 - u) ** 0.55 * (u < 0.1 ? 1 : wave ** (u * 2.5));
        const head = Math.hypot(dx, dy) / R;
        d = Math.min(head, Math.max(Math.abs(dy) / Math.max(half, 0.01), u));
      }
      if (d > 1) continue;
      // The core sits forward in the head, and a streak of light curls back
      // through the flame.
      const core = Math.hypot(dx - R * 0.3, dy * 1.1) / R;
      const u = Math.max(0, -dx / L);
      const streak = dx < 0 && u < 0.75 && Math.abs(dy - R * 0.35 * Math.sin(u * 7 - t / 45)) < 0.8;
      put(x, y, core < 0.38 ? 4 : core < 0.6 || (streak && d < 0.85) ? 3 : d < 0.72 ? 2 : d < 0.88 ? 1 : 0);
    }
}

// Each frame of the flight sheds sparks behind the ball, which drift back and
// fade.
export function shed(t: number, w: number, h: number, sparks: Spark[]) {
  const { x, scale } = ballAt(t, w);
  if (t > 217 && scale > 0.5)
    for (let i = 0; i < 4; i++) sparks.push({ x: x - 4 - Math.random() * 10, y: h * 0.55 + (Math.random() - 0.5) * 12, vx: -0.2 - Math.random() * 0.6, vy: (Math.random() - 0.5) * 0.6, life: 1 });
  for (const p of sparks) {
    p.x += p.vx;
    p.y += p.vy;
    p.life -= 0.06;
  }
}
