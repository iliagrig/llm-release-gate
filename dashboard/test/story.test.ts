import { describe, expect, it } from "vitest";
import { BLOCK, caseScore, meanAfter, PASS, runAt, UNSURE } from "../components/home/story";

const rounded = (x: number) => x.toFixed(3);

describe("the home page's runs", () => {
  it("average to each case's mean in the example", () => {
    for (const s of [UNSURE, BLOCK, PASS])
      for (const arm of ["base", "cand"] as const)
        s[arm].forEach((mean, k) => {
          const runs = Array.from({ length: s.runs }, (_, r) => caseScore(s, arm, k, r));
          expect(runs.every((x) => x >= 0 && x <= 1)).toBe(true);
          expect(runs.reduce((a, b) => a + b, 0) / s.runs).toBeCloseTo(mean, 3);
        });
  });

  it("start with the first runs the typo example states and end on the comments' means", () => {
    expect(UNSURE.runs).toBe(5);
    expect(rounded(meanAfter(UNSURE, "base", 0))).toBe("0.700");
    expect(rounded(meanAfter(UNSURE, "cand", 0))).toBe("0.600");
    const ends = [UNSURE, BLOCK, PASS].map((s) => [s.runs, rounded(meanAfter(s, "base", s.runs - 1)), rounded(meanAfter(s, "cand", s.runs - 1))]);
    expect(ends).toEqual([
      [5, "0.640", "0.620"],
      [5, "0.800", "0.500"],
      [11, "0.925", "0.920"],
    ]);
  });

  it("show one run up to stop 1 and all five by stop 2", () => {
    expect([0, 1, 1.5, 1.8, 2, 6].map(runAt)).toEqual([0, 0, 0, 2, 4, 4]);
  });
});
