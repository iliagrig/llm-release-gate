import { describe, expect, it } from "vitest";
import { wheelGestures } from "../components/home/steps";

/** How many gestures a list of [time in ms, delta] counts as. */
const count = (events: [number, number][]) => {
  const isNew = wheelGestures();
  return events.filter(([time, delta]) => isNew(time, delta)).length;
};

/** A swipe on a trackpad: it grows for 100 ms, then fades for `ms`. */
const swipe = (start: number, peak: number, ms = 1400): [number, number][] =>
  Array.from({ length: Math.floor((100 + ms) / 16) }, (_, i) => {
    const t = i * 16;
    const size = t < 100 ? (peak * (t + 16)) / 116 : peak * Math.exp(-(t - 100) / (ms / 5));
    return [start + t, Math.max(1, Math.round(size + Math.sin(i * 2.4) * size * 0.08))];
  });

describe("a gesture of the wheel", () => {
  it("is one swipe with its fading rest, weak or strong", () => {
    for (const peak of [4, 12, 60, 250]) expect(count(swipe(0, peak))).toBe(1);
  });

  it("is new when the next swipe comes before the last has faded", () => {
    expect(count([...swipe(0, 120).filter(([t]) => t < 700), ...swipe(700, 120)])).toBe(2);
  });

  it("is new when the direction turns", () => {
    expect(count([...swipe(0, 60).slice(0, 20), ...swipe(320, 60).map(([t, d]): [number, number] => [t, -d])])).toBe(2);
  });

  it("is one flick of a mouse wheel, however many notches", () => {
    expect(count([[0, 100]])).toBe(1);
    expect(count([0, 40, 80, 120, 170].map((t) => [t, 100]))).toBe(1);
    expect(count([0, 600, 1200].map((t) => [t, 100]))).toBe(3);
  });

  it("comes about once a second while a mouse wheel keeps turning", () => {
    expect(count(Array.from({ length: 60 }, (_, i) => [i * 50, 100]))).toBe(4);
  });
});
