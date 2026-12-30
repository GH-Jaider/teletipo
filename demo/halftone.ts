/**
 * A small halftone press: a lit scene goes in, a screen of square dots comes
 * out.
 *
 * Each scene is a function from a point on the plate to a tone. The press
 * samples it once per cell of a fixed, staggered grid and keeps the result, so
 * the expensive part runs once per size; a theme change only re-inks the same
 * dots. Flat squares, no blur and no alpha: the shading is all dot size.
 */

export type Vec = readonly [number, number, number];

/** Which ribbon a dot is struck with. "sky" is ground: never inverted. */
export type Ink = "sky" | "body" | "red";

export interface Sample {
  tone: number;
  ink: Ink;
}

/** x runs -aspect..aspect and y runs -1..1, up. */
export type Scene = (x: number, y: number) => Sample;

export interface Screen {
  cell: number;
  dots: { x: number; y: number; tone: number; ink: Ink }[];
}

/* ----------------------------------------------------------------- maths -- */

export const clamp = (v: number, lo = 0, hi = 1): number =>
  v < lo ? lo : v > hi ? hi : v;

export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export const dot = (a: Vec, b: Vec): number =>
  a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export const normalize = (a: Vec): Vec => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

/** Deterministic 0..1 noise: the same plate prints the same way every time. */
export const hash = (x: number, y: number, seed = 0): number => {
  const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

export function noise(x: number, y: number, seed = 0): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const u = smooth(0, 1, x - ix);
  const v = smooth(0, 1, y - iy);
  const top = hash(ix, iy, seed) * (1 - u) + hash(ix + 1, iy, seed) * u;
  const low = hash(ix, iy + 1, seed) * (1 - u) + hash(ix + 1, iy + 1, seed) * u;
  return top * (1 - v) + low * v;
}

/* ---------------------------------------------------------------- camera -- */

export interface Camera {
  eye: Vec;
  ray(x: number, y: number): Vec;
  /** World point to plate coordinates, for the vector strokes on top. */
  project(p: Vec): readonly [number, number];
}

export function camera(eye: Vec, target: Vec, zoom: number): Camera {
  const f = normalize([
    target[0] - eye[0],
    target[1] - eye[1],
    target[2] - eye[2],
  ]);
  const r = normalize(cross(f, [0, 1, 0]));
  const u = cross(r, f);
  return {
    eye,
    ray: (x, y) =>
      normalize([
        f[0] * zoom + r[0] * x + u[0] * y,
        f[1] * zoom + r[1] * x + u[1] * y,
        f[2] * zoom + r[2] * x + u[2] * y,
      ]),
    project(p) {
      const d: Vec = [p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]];
      const z = dot(d, f);
      return [(dot(d, r) / z) * zoom, (dot(d, u) / z) * zoom];
    },
  };
}

/* ------------------------------------------------------ distance fields -- */

export const box = (
  x: number, y: number, z: number,
  hx: number, hy: number, hz: number,
  round = 0,
): number => {
  const qx = Math.abs(x) - hx + round;
  const qy = Math.abs(y) - hy + round;
  const qz = Math.abs(z) - hz + round;
  return (
    Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) +
    Math.min(Math.max(qx, qy, qz), 0) -
    round
  );
};

/** A cylinder lying along the first argument. */
export const cylinder = (
  along: number, a: number, b: number,
  radius: number, half: number,
): number => {
  const dr = Math.hypot(a, b) - radius;
  const dl = Math.abs(along) - half;
  return Math.min(Math.max(dr, dl), 0) + Math.hypot(Math.max(dr, 0), Math.max(dl, 0));
};

export const capsule = (p: Vec, a: Vec, b: Vec, radius: number): number => {
  const pa: Vec = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const ba: Vec = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const h = clamp(dot(pa, ba) / dot(ba, ba));
  return (
    Math.hypot(pa[0] - ba[0] * h, pa[1] - ba[1] * h, pa[2] - ba[2] * h) - radius
  );
};

export type Field = (p: Vec) => number;

export interface Hit {
  p: Vec;
  n: Vec;
  /** 0 in full shadow, 1 in full light. */
  light: number;
  /** 0 in a crease, 1 in the open. */
  open: number;
}

const along = (o: Vec, d: Vec, t: number): Vec => [
  o[0] + d[0] * t,
  o[1] + d[1] * t,
  o[2] + d[2] * t,
];

/** Walk a ray into a field; null when it leaves without touching anything. */
export function march(field: Field, eye: Vec, ray: Vec, key: Vec, far = 20): Hit | null {
  let t = 0;
  let p = eye;
  let hit = false;
  for (let i = 0; i < 140 && t < far; i++) {
    p = along(eye, ray, t);
    const d = field(p);
    if (d < 0.002) {
      hit = true;
      break;
    }
    t += d * 0.85;
  }
  if (!hit) return null;

  const e = 0.004;
  const n = normalize([
    field([p[0] + e, p[1], p[2]]) - field([p[0] - e, p[1], p[2]]),
    field([p[0], p[1] + e, p[2]]) - field([p[0], p[1] - e, p[2]]),
    field([p[0], p[1], p[2] + e]) - field([p[0], p[1], p[2] - e]),
  ]);

  const from = along(p, n, 0.02);
  let shade = 1;
  for (let s = 0.03, i = 0; i < 40 && s < 5; i++) {
    const d = field(along(from, key, s));
    if (d < 0.002) {
      shade = 0;
      break;
    }
    shade = Math.min(shade, (10 * d) / s);
    s += clamp(d, 0.02, 0.3);
  }
  return {
    p,
    n,
    light: Math.max(0, dot(n, key)) * shade,
    open: clamp(field(along(p, n, 0.12)) / 0.12),
  };
}

/* ----------------------------------------------------------------- press -- */

/** Expose a scene onto the grid. Odd rows sit half a cell over. */
export function expose(scene: Scene, width: number, height: number, cell: number): Screen {
  const dots: Screen["dots"] = [];
  const rows = Math.ceil(height / cell);
  const columns = Math.ceil(width / cell);
  for (let row = 0; row < rows; row++) {
    const y = (row + 0.5) * cell;
    for (let column = 0; column < columns; column++) {
      const x = (column + (row % 2 ? 0.75 : 0.25)) * cell;
      const sample = scene((x * 2 - width) / height, 1 - (y * 2) / height);
      if (sample.tone > 0.02 || sample.ink === "body") dots.push({ x, y, ...sample });
    }
  }
  return { cell, dots };
}

/**
 * Strike the dots. On a light ground the ink is dark, so the lit side of a
 * body has to be the bare one: its tone flips, and the sky's does not.
 */
export function strike(
  ctx: CanvasRenderingContext2D,
  screen: Screen,
  inks: { ink: string; red: string },
  light: boolean,
  scale: number,
): void {
  for (const { x, y, tone, ink } of screen.dots) {
    const value = light && ink === "body" ? 1 - tone * 0.94 : tone;
    // Area follows tone. Snapped to device pixels, which keeps edges hard.
    const size = Math.round(Math.sqrt(clamp(value)) * screen.cell * scale);
    if (size < 1) continue;
    ctx.fillStyle = ink === "red" ? inks.red : inks.ink;
    ctx.fillRect(
      Math.round(x * scale - size / 2),
      Math.round(y * scale - size / 2),
      size,
      size,
    );
  }
}
