import type { Arm } from "@/components/docs/figures/examples";

/*
 * How things on the home page move: without a jump in place or in speed, whenever and wherever the reader turns round.
 */

/** A smooth curve through the points [at, value], which does not swing past them and is level at both ends (Fritsch–Carlson). */
export function curve(points: [number, number][]): (at: number) => number {
  const rise = points.slice(1).map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]));
  const slope = points.map(([x], i) => {
    if (i === 0 || i === points.length - 1 || rise[i - 1] * rise[i] <= 0) return 0;
    const [a, b] = [x - points[i - 1][0], points[i + 1][0] - x];
    return (3 * (a + b)) / ((2 * b + a) / rise[i - 1] + (b + 2 * a) / rise[i]);
  });
  return (at) => {
    if (at <= points[0][0]) return points[0][1];
    const i = points.findIndex(([x]) => x > at) - 1;
    if (i < 0) return points[points.length - 1][1];
    const [[x0, y0], [x1, y1]] = [points[i], points[i + 1]];
    const w = x1 - x0;
    const t = (at - x0) / w;
    return y0 + (y1 - y0) * t * t * (3 - 2 * t) + w * t * (1 - t) * (slope[i] * (1 - t) - slope[i + 1] * t);
  };
}

/**
 * The way from 0 to `way`, `t` from 0 to 1: it sets out with `speed` (per whole way in time) and ends at rest. So a page
 * that turns round slows down first.
 */
export const glide = (way: number, speed: number, t: number) =>
  way * t ** 3 * (10 - 15 * t + 6 * t * t) + speed * t * (1 - t) ** 3 * (1 + 3 * t);

export type Moving = { x: number; speed: number };

/** Pulls `m` to `to` like a spring that does not swing; `rate` is how fast, per second. */
export function follow(m: Moving, to: number, rate: number, dt: number) {
  const off = m.x - to;
  const pull = (m.speed + rate * off) * dt;
  const fade = Math.exp(-rate * dt);
  m.x = to + (off + pull) * fade;
  m.speed = (m.speed - rate * pull) * fade;
}

export const GATE = 62;
export const HALT = 56.5; // a train's middle of the engine, in front of a closed barrier
export const AWAY = 87; // where a train that may go on comes to rest, far down the joined rail

/** A train stands `x` ahead of the place on the rail that the scroll gives both. */
export type Trains = Record<Arm, Moving>;

const LEAVE = { top: 13, rate: 0.55 };
const RETURN = { top: 18, rate: 1.6 };

/**
 * Drives the trains `dt` seconds on: `winner` pulls out through the gate and any other train backs up. The rail behind the
 * gate has room for one, so the winner waits until the other is back. Returns who may go.
 */
export function drive(trains: Trains, winner: Arm | null, rail: number, dt: number): Arm | null {
  const other = trains[winner === "base" ? "cand" : "base"];
  const go = rail + other.x < GATE && other.speed <= 0 ? winner : null;
  for (const arm of ["base", "cand"] as const) {
    const t = trains[arm];
    const way = (arm === go ? AWAY - HALT : 0) - t.x;
    const { top, rate } = way > 0 ? LEAVE : RETURN;
    const force = way > 0 && t.speed >= 0 ? 7 : 12; // it pulls out gently, but brakes and backs up faster
    // As fast as it may be and still stop in time, reached by no more than `force`.
    const wanted = Math.sign(way) * Math.min(top, Math.abs(way) * rate, Math.sqrt(1.6 * force * Math.abs(way)));
    t.speed += Math.max(-force * dt, Math.min(force * dt, wanted - t.speed));
    t.x += t.speed * dt;
  }
  return go;
}
