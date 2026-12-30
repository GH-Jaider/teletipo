/**
 * The front page's machine, drawn entirely in code: a lit distance field, put
 * through halftone.ts in whichever palette is active.
 */

import {
  box, camera, clamp, cylinder, dot, hash, march,
  normalize, smooth,
} from "./halftone";
import type { Sample, Scene, Vec } from "./halftone";

export type Point = readonly [number, number];

export interface Plate {
  scene: Scene;
  /** Vector strokes over the dots, in plate coordinates. */
  signal(t: number): { lines: Point[][]; nodes: { at: Point; r: number }[] };
}

const NOTHING: Sample = { tone: 0, ink: "sky" };

function stars(x: number, y: number, density: number): Sample {
  const roll = hash(Math.round(x * 400), Math.round(y * 400), 3);
  if (roll > density) return NOTHING;
  return { tone: 0.08 + 0.5 * hash(x * 91, y * 57, 8) ** 3, ink: "sky" };
}

const curve = (a: Point, b: Point, c: Point, d: Point): Point[] =>
  Array.from({ length: 49 }, (_, i) => {
    const t = i / 48;
    const s = 1 - t;
    const mix = (k: 0 | 1): number =>
      s ** 3 * a[k] + 3 * s * s * t * b[k] + 3 * s * t * t * c[k] + t ** 3 * d[k];
    return [mix(0), mix(1)];
  });

const at = (line: Point[], t: number): Point =>
  line[Math.min(line.length - 1, Math.floor(t * line.length))] ?? [0, 0];

/* ------------------------------------------------------------- teletype -- */

/** `trim` lights the cut edges of the sheet like its face, for a clean outline. */
export function teletype(sky = true, trim = false): Plate {
  const cam = camera([-3.6, 4.1, 7.2], [0.55, 1.3, 0], 3.25);
  const key = normalize([-0.5, 0.85, 0.55]);
  const tilt = 0.3;
  const ct = Math.cos(tilt);
  const st = Math.sin(tilt);

  /** Into the sloped keyboard deck's own axes. */
  const deck = (p: Vec): Vec => {
    const y = p[1] - 0.72;
    const z = p[2] - 0.72;
    return [p[0], y * ct - z * -st, z * ct - y * st];
  };

  const keys = (d: Vec): number => {
    const row = clamp(Math.round(d[2] / 0.23), -1, 2);
    const shift = row * 0.07;
    const column = clamp(Math.round((d[0] - shift) / 0.25), -5, 5);
    return (
      cylinder(d[1] - 0.17, d[0] - shift - column * 0.25, d[2] - row * 0.23, 0.086, 0.06) - 0.012
    );
  };

  /** The sheet leans back and curls away at the top. */
  const paper = (p: Vec): number => {
    const h = p[1] - 1.55;
    const z = p[2] + 0.42 + h * 0.16 + Math.max(0, h - 0.9) ** 2 * 0.55;
    return box(p[0], p[1] - 2.35, z, 0.98, 0.95, 0.018) * 0.8;
  };

  const field = (p: Vec): number => {
    const d = deck(p);
    return Math.min(
      p[1],
      box(p[0], p[1] - 0.32, p[2] - 0.12, 1.75, 0.32, 1.25, 0.07),
      box(d[0], d[1], d[2], 1.62, 0.12, 0.66, 0.05),
      keys(d),
      box(p[0], p[1] - 0.95, p[2] + 0.5, 1.62, 0.5, 0.52, 0.1),
      cylinder(p[0], p[1] - 1.56, p[2] + 0.36, 0.17, 1.42),
      cylinder(Math.abs(p[0]) - 1.6, p[1] - 1.56, p[2] + 0.36, 0.24, 0.09),
      paper(p),
    );
  };

  const LINE = 0.17;
  const scene: Scene = (x, y) => {
    const hit = march(field, cam.eye, cam.ray(x, y), key);
    if (!hit) return sky ? stars(x, y, 0.006) : NOTHING;
    const { p, n, light, open } = hit;

    if (p[1] < 0.01) {
      // The desk is only there to catch the shadow, and fades out.
      const fade = 1 - smooth(1.4, 3.6, Math.hypot(p[0] * 0.8, p[2]));
      return { tone: 0.2 * light * fade * open, ink: "sky" };
    }
    if (trim && paper(p) < 0.006 && n[2] <= 0.3) return { tone: 0.9, ink: "body" };
    if (paper(p) < 0.006 && n[2] > 0.3) {
      const row = Math.floor((p[1] - 1.8) / LINE);
      const inRow = (p[1] - 1.8) / LINE - row;
      const length = 0.35 + 1.25 * hash(row, 4);
      const u = p[0] + 0.8;
      if (row >= 0 && row < 8 && inRow < 0.5 && u > 0 && u < length) {
        const word = hash(Math.floor(u / 0.075), row, 11) > 0.2;
        if (word) return row === 0 ? { tone: 0.95, ink: "red" } : { tone: 0.06, ink: "body" };
      }
      return { tone: clamp(0.5 + 0.55 * light), ink: "body" };
    }
    const cap = keys(deck(p)) < 0.006;
    const rim = (1 - Math.abs(dot(n, cam.ray(x, y)))) ** 3;
    const albedo = cap ? 1.05 : 0.5;
    return { tone: clamp((0.05 + albedo * light) * (0.35 + 0.65 * open) + rim * 0.22), ink: "body" };
  };

  // The line out: from the corner of the case, off the edge of the plate.
  const [sx, sy] = cam.project([1.74, 0.34, 1.3]);
  const wire = curve([sx, sy], [sx + 0.6, sy - 0.3], [sx + 0.35, 0.28], [4, 0.3]);
  return {
    scene,
    signal: (t) => ({
      lines: [wire],
      nodes: [
        { at: [sx, sy], r: 4 },
        { at: at(wire, (t * 0.22) % 1), r: 5 },
      ],
    }),
  };
}

/* ----------------------------------------------------------------- dish -- */
