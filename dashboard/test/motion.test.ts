import { describe, expect, it } from "vitest";
import { AWAY, curve, drive, follow, GATE, glide, HALT, type Trains } from "../components/home/motion";

const DT = 1 / 60;

describe("a curve", () => {
  const at = curve([[0, 3], [0.5, 8], [1, 24], [2, 24], [3, 10]]);

  it("goes through its points and stays between them", () => {
    expect([0, 0.5, 1, 2, 3].map(at)).toEqual([3, 8, 24, 24, 10]);
    expect([-1, 9].map(at)).toEqual([3, 10]);
    for (let p = 0; p <= 3; p += 0.01) expect(at(p)).toBeGreaterThanOrEqual(3 - 1e-9);
    for (let p = 0; p <= 3; p += 0.01) expect(at(p)).toBeLessThanOrEqual(24 + 1e-9);
  });

  it("has no jump in speed", () => {
    const speed = (p: number) => (at(p + 1e-4) - at(p)) / 1e-4;
    for (let p = 0; p < 3; p += 0.001) expect(Math.abs(speed(p + 0.001) - speed(p))).toBeLessThan(0.5);
  });
});

it("a page that turns round slows down first and ends at rest", () => {
  const speed = (t: number) => (glide(-900, 1500, t + 1e-5) - glide(-900, 1500, t)) / 1e-5;
  expect(speed(0)).toBeCloseTo(1500, 0);
  expect(speed(1 - 1e-5)).toBeCloseTo(0, 0);
  expect([glide(-900, 1500, 0), glide(-900, 1500, 1)]).toEqual([0, -900]);
});

it("the story follows the page without swinging past it", () => {
  const story = { x: 0, speed: 0 };
  let last = 0;
  for (let i = 0; i < 120; i++) {
    follow(story, 1, 9, DT);
    expect(story.x).toBeGreaterThan(last);
    expect(story.x).toBeLessThan(1);
    last = story.x;
  }
  expect(story.x).toBeCloseTo(1, 3);
});

describe("the trains at the gate", () => {
  const start = (): Trains => ({ base: { x: 0, speed: 0 }, cand: { x: 0, speed: 0 } });

  it("come to rest down the line, or back in front of the gate", () => {
    const trains = start();
    for (let i = 0; i < 12 / DT; i++) drive(trains, "base", HALT, DT);
    expect(HALT + trains.base.x).toBeCloseTo(AWAY, 0);
    for (let i = 0; i < 6 / DT; i++) drive(trains, null, HALT, DT);
    expect(trains.base.x).toBeCloseTo(0, 1);
  });

  it("never jump and never meet, however often the reader turns round", () => {
    const verdicts = [null, "base", "cand", "base", null, "cand", null, "base", "cand"] as const;
    for (const every of [0.15, 0.4, 0.9, 1.7, 3, 6]) {
      const trains = start();
      for (let i = 0; i < 60 / DT; i++) {
        const before = structuredClone(trains);
        drive(trains, verdicts[Math.floor((i * DT) / every) % verdicts.length], HALT, DT);
        for (const arm of ["base", "cand"] as const) {
          expect(Math.abs(trains[arm].x - before[arm].x)).toBeLessThanOrEqual(18.2 * DT);
          expect(Math.abs(trains[arm].speed - before[arm].speed)).toBeLessThanOrEqual(12.001 * DT);
          expect(trains[arm].x).toBeGreaterThan(-0.5);
        }
        // The rails join well behind the gate: at least one train is on its own side.
        expect(HALT + Math.min(trains.base.x, trains.cand.x)).toBeLessThan(GATE + 6);
      }
    }
  });
});
