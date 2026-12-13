// The solids of the shapes, as signed distance functions within the unit
// sphere, and their depth maps seen along -z by an orthographic camera.

type Sdf = (x: number, y: number, z: number) => number;

const len2 = (a: number, b: number) => Math.sqrt(a * a + b * b);

// A flat 2D shape of signed distance d at height z, inflated into a cushion of
// thickness h and rounding r.
const cushion = (d: number, z: number, h: number, r: number) => {
  const a = d + r;
  const b = Math.abs(z) - h;
  return len2(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r;
};

// The heart of Inigo Quilez, 2D, the point at the bottom.
function heart(x: number, y: number): number {
  x = Math.abs(x);
  if (x + y > 1) return len2(x - 0.25, y - 0.75) - Math.SQRT2 / 4;
  const a = len2(x, y - 1);
  const t = 0.5 * Math.max(x + y, 0);
  const b = len2(x - t, y - t);
  return Math.min(a, b) * Math.sign(x - y);
}

// The regular star of n points of Inigo Quilez, outer radius r, inner angle m.
function star(x: number, y: number, r: number, n: number, m: number): number {
  const an = Math.PI / n;
  const en = Math.PI / m;
  const acx = Math.cos(an), acy = Math.sin(an);
  const ecx = Math.cos(en), ecy = Math.sin(en);
  let bn = (Math.atan2(x, y) % (2 * an) + 2 * an) % (2 * an) - an;
  const l = len2(x, y);
  let px = l * Math.cos(bn) - r * acx;
  let py = l * Math.abs(Math.sin(bn)) - r * acy;
  const h = Math.min(Math.max(-(px * ecx + py * ecy) / (ecx * ecx + ecy * ecy), 0), (r * acy) / ecy);
  px += ecx * h;
  py += ecy * h;
  return len2(px, py) * Math.sign(px);
}

const torus = (x: number, y: number, z: number, R: number, r: number) => len2(len2(x, z) - R, y) - r;

// The signed distance to a closed polygon of Inigo Quilez, 2D.
type Polygon = [number, number][];
function polygon(x: number, y: number, v: Polygon): number {
  let d = (x - v[0][0]) ** 2 + (y - v[0][1]) ** 2;
  let s = 1;
  for (let i = 0, j = v.length - 1; i < v.length; j = i, i++) {
    const ex = v[j][0] - v[i][0], ey = v[j][1] - v[i][1];
    const wx = x - v[i][0], wy = y - v[i][1];
    const t = Math.min(Math.max((wx * ex + wy * ey) / (ex * ex + ey * ey), 0), 1);
    d = Math.min(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2);
    const a = y >= v[i][1], b = y < v[j][1], c = ex * wy > ey * wx;
    if ((a && b && c) || (!a && !b && !c)) s = -s;
  }
  return s * Math.sqrt(d);
}
const mirror = (v: Polygon): Polygon => v.map(([x, y]) => [-x, y] as [number, number]).reverse();
const ball = (x: number, y: number, z: number, cx: number, cy: number, cz: number, r: number) => len2(len2(x - cx, y - cy), z - cz) - r;
// The smooth minimum, so that two parts join with a fillet of size k.
const smin = (a: number, b: number, k: number) => {
  const h = Math.min(Math.max(0.5 + (0.5 * (b - a)) / k, 0), 1);
  return b + (a - b) * h - k * h * (1 - h);
};

// The left ear of a spitz, y up.
const EARS: Polygon = [[-0.56, 0.36], [-0.44, 0.96], [-0.06, 0.5]];
// The head of a bull, its horns and its ears.
const BULL: Polygon = [[-0.42, 0.38], [0.42, 0.38], [0.52, 0.02], [0.4, -0.52], [0.32, -0.8], [-0.32, -0.8], [-0.4, -0.52], [-0.52, 0.02]];
const HORN: Polygon = [[-0.36, 0.3], [-0.68, 0.3], [-0.9, 0.48], [-0.99, 0.86], [-0.86, 0.66], [-0.66, 0.5], [-0.38, 0.5]];
const EAR: Polygon = [[-0.48, 0.22], [-0.86, 0.14], [-0.82, 0.04], [-0.48, 0.02]];
// The bitcoin sign on the face of the coin, 2D, tilted 14 degrees as in its
// logo: a B of a stem, three bars and two bowls, with two strokes through its
// top and its bottom.
const box2 = (x: number, y: number, cx: number, cy: number, hx: number, hy: number) => {
  const qx = Math.abs(x - cx) - hx, qy = Math.abs(y - cy) - hy;
  return len2(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0);
};
const bowl = (x: number, y: number, cx: number, cy: number, r: number, t: number) => Math.max(Math.abs(len2(x - cx, y - cy) - r) - t / 2, cx - x);
function bitcoin(x: number, y: number): number {
  const a = (14 * Math.PI) / 180;
  [x, y] = [x * Math.cos(a) - y * Math.sin(a) + 0.04, x * Math.sin(a) + y * Math.cos(a)];
  return Math.min(
    box2(x, y, -0.21, 0, 0.065, 0.425),
    box2(x, y, -0.12, 0.355, 0.12, 0.065),
    box2(x, y, -0.11, 0.01, 0.13, 0.065),
    box2(x, y, -0.1, -0.36, 0.12, 0.065),
    bowl(x, y, 0, 0.21, 0.145, 0.13),
    bowl(x, y, 0.02, -0.18, 0.18, 0.13),
    box2(x, y, -0.17, 0, 0.032, 0.54),
    box2(x, y, -0.04, 0.48, 0.032, 0.07),
    box2(x, y, -0.04, -0.48, 0.032, 0.07),
  );
}

export const SHAPES: Record<string, { sdf: Sdf; yaw: number; pitch: number }> = {
  sfera: { sdf: (x, y, z) => len2(len2(x, y), z) - 0.92, yaw: 0, pitch: 0 },
  ciambella: { sdf: (x, y, z) => torus(x, y, z, 0.62, 0.3), yaw: 0, pitch: 1.05 },
  cubo: {
    sdf: (x, y, z) => {
      const qx = Math.abs(x) - 0.42, qy = Math.abs(y) - 0.42, qz = Math.abs(z) - 0.42;
      return len2(len2(Math.max(qx, 0), Math.max(qy, 0)), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - 0.1;
    },
    yaw: 0.62,
    pitch: 0.5,
  },
  cuore: { sdf: (x, y, z) => cushion(heart(x * 1.05, y * 1.05 + 0.62) / 1.05, z, 0.04, 0.3), yaw: 0, pitch: 0 },
  stella: { sdf: (x, y, z) => cushion(star(x, y, 0.95, 5, 2.6), z, 0.04, 0.22), yaw: 0, pitch: 0 },
  anelli: {
    sdf: (x, y, z) => Math.min(torus(x + 0.3, y, z, 0.46, 0.15), torus(x - 0.3, z, y, 0.46, 0.15)),
    yaw: 0.35,
    pitch: 0.6,
  },
  ottaedro: { sdf: (x, y, z) => (Math.abs(x) + Math.abs(y) + Math.abs(z) - 0.86) * 0.57735, yaw: 0.5, pitch: 0.35 },
  onde: { sdf: (x, y, z) => Math.max(z - 0.28 * Math.cos(len2(x, y) * 9) * Math.exp(-len2(x, y) * 1.6) - 0.2, len2(x, y) - 0.98, -z - 0.3) * 0.5, yaw: 0, pitch: 0 },
  volpino: {
    // A small spitz: a round head in a ruff of fur, pointed ears, a short
    // muzzle.
    sdf: (x, y, z) => {
      const a = Math.atan2(y, x);
      const fur = 0.7 + 0.03 * Math.cos(a * 13) + 0.015 * Math.cos(a * 22 + 1);
      const ruff = cushion(len2(x, y + 0.08) - fur, z + 0.1, 0.02, 0.3);
      const head = smin(ruff, ball(x, y, z, 0, 0.12, 0.02, 0.5), 0.15);
      const ears = Math.min(cushion(polygon(x, y, EARS), z - 0.12, 0, 0.12), cushion(polygon(x, y, mirror(EARS)), z - 0.12, 0, 0.12));
      const muzzle = smin(smin(head, ears, 0.1), ball(x, y, z, 0, -0.12, 0.4, 0.2), 0.12);
      const nose = Math.min(muzzle, ball(x, y, z, 0, -0.06, 0.6, 0.08));
      const eyes = Math.min(ball(x, y, z, -0.22, 0.2, 0.52, 0.08), ball(x, y, z, 0.22, 0.2, 0.52, 0.08));
      return Math.max(nose, -eyes);
    },
    yaw: 0,
    pitch: 0,
  },
  toro: {
    sdf: (x, y, z) => {
      const head = cushion(polygon(x, y, BULL), z, 0.08, 0.3);
      const muzzle = smin(head, ball(x, y * 1.4, z, 0, -0.86, 0.14, 0.4) * 0.8, 0.1);
      const horns = Math.min(cushion(polygon(x, y, HORN), z, 0, 0.1), cushion(polygon(x, y, mirror(HORN)), z, 0, 0.1));
      const ears = Math.min(cushion(polygon(x, y, EAR), z, 0, 0.07), cushion(polygon(x, y, mirror(EAR)), z, 0, 0.07));
      const nostrils = Math.min(ball(x, y, z, -0.13, -0.68, 0.44, 0.07), ball(x, y, z, 0.13, -0.68, 0.44, 0.07));
      return Math.max(smin(Math.min(muzzle, horns), ears, 0.06), -nostrils);
    },
    yaw: 0,
    pitch: 0,
  },
  carta: {
    // A playing card in flight, with a spade raised on its face.
    sdf: (x, y, z) => {
      const qx = Math.abs(x) - 0.42, qy = Math.abs(y) - 0.72, qz = Math.abs(z) - 0.02;
      const d2 = len2(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - 0.08;
      const card = len2(Math.max(d2, 0), Math.max(qz, 0)) + Math.min(Math.max(d2, qz), 0);
      const spade = Math.min(heart(x * 3.2, (0.25 - y) * 3.2) / 3.2, polygon(x, y, [[0, 0], [0.1, -0.22], [-0.1, -0.22]]));
      return Math.min(card, cushion(spade, z - 0.04, 0.01, 0.04));
    },
    yaw: 0.55,
    pitch: 0.35,
  },
  allarme: {
    // An exclamation mark: a bar that narrows down, and a dot.
    sdf: (x, y, z) => {
      const t = Math.min(Math.max((y + 0.02) / 0.8, 0), 1);
      const bar = len2(len2(x, y - (-0.02 + 0.8 * t)), z) - (0.09 + 0.09 * t);
      return Math.min(bar, ball(x, y, z, 0, -0.52, 0, 0.15));
    },
    yaw: 0,
    pitch: 0,
  },
  moneta: {
    sdf: (x, y, z) => {
      const r = len2(x, y);
      const disc = len2(Math.max(r - 0.86, 0), Math.max(Math.abs(z) - 0.08, 0)) - 0.04;
      const rim = len2(r - 0.82, z - 0.1) - 0.05;
      const ridges = r > 0.86 ? 0.006 * Math.cos(Math.atan2(y, x) * 90) : 0;
      return Math.min(disc + ridges, rim, cushion(bitcoin(x, y), z - 0.14, 0.06, 0.05));
    },
    yaw: -0.3,
    pitch: 0.25,
  },
};

// The depth map of a shape on a square of n pixels, y up: 0 where the ray misses,
// and from LOW to 1 over the depth of the unit sphere where it hits.
const LOW = 0.18;
export function shapeDepth(name: string, n: number, yaw: number, pitch: number): Float32Array {
  const { sdf } = SHAPES[name];
  const out = new Float32Array(n * n);
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n) * 2.1 - 1.05;
      const y = 1.05 - ((j + 0.5) / n) * 2.1;
      if (x * x + y * y > 1.1) continue;
      let z = 1.1;
      for (let s = 0; s < 96 && z > -1.1; s++) {
        // The point in the frame of the solid: the inverse of the pitch about
        // x, then of the yaw about y.
        const y1 = y * cp - z * sp, z1 = y * sp + z * cp;
        const x2 = x * cy + z1 * sy, z2 = -x * sy + z1 * cy;
        const d = sdf(x2, y1, z2);
        if (d < 0.0015) {
          out[j * n + i] = LOW + (1 - LOW) * Math.min(Math.max((z + 1.1) / 2.2, 0), 1);
          break;
        }
        z -= Math.max(d, 0.004);
      }
    }
  return out;
}
