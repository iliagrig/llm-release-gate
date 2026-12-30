import { EXAMPLES, type Arm, type Outcome } from "@/components/docs/figures/examples";

/** What the home page tells, a stop of the scroll each: 0 what it does, 1 one run, 2 five runs, 3–5 the verdicts, 6 the end. */
export const STOPS = 7;

/** One of the docs' made-up pull requests, its title cut to fit the board: each case's mean score over the runs, for both versions. */
export type Story = { app: string; title: string; pr: number; outcome: Outcome; runs: number; base: number[]; cand: number[] };

function story(outcome: Outcome, pr: number, title: string): Story {
  const ex = EXAMPLES.find((e) => e.outcome === outcome)!;
  return {
    app: ex.app,
    title,
    pr,
    outcome,
    runs: Number(ex.comment.match(/, (\d+) runs of each version/)![1]),
    base: ex.cases.map((c) => c[1]),
    cand: ex.cases.map((c) => c[2]),
  };
}

export const UNSURE = story("not sure yet", 87, "Fix prompt typos");
export const BLOCK = story("block", 42, "Shorten the prompt");
export const PASS = story("pass", 73, "Use a newer model");

/** The pull request on stage at a scroll position: they change half way between the verdicts' stops. */
export const storyAt = (p: number): Story => (p < 3.5 ? BLOCK : p < 4.5 ? UNSURE : PASS);

/** Whether the trains are at the gate, where the signal shows the verdict. */
export const atGate = (p: number) => p > 2.62;

/** The run (from 0) that the lamps show at a scroll position: the first at stop 1, all five by stop 2. */
export const runAt = (p: number) => Math.min(BLOCK.runs - 1, Math.max(0, Math.floor((p - 1.55) / 0.11)));

/**
 * The score of case `k` in run `r` (from 0). The examples state only means, so the lost points are spread over the runs:
 * a whole case at a time, or a quarter (one of four fields) where the mean needs it. A case that got worse loses first,
 * which gives the typo example the first runs its note states, 0.70 and 0.60.
 */
export function caseScore(s: Story, arm: Arm, k: number, r: number): number {
  const lostRuns = (1 - s[arm][k]) * s.runs;
  const unit = Math.abs(lostRuns - Math.round(lostRuns)) < 0.01 ? 1 : 0.25;
  const share = Math.round(lostRuns / unit) / s.runs;
  const phase = arm === "cand" && s.cand[k] < s.base[k] ? 0.99 : 0.5;
  return 1 - unit * (Math.floor((r + 1) * share + phase) - Math.floor(r * share + phase));
}

/** The mean score over the cases and the runs 0..r. */
export function meanAfter(s: Story, arm: Arm, r: number): number {
  let sum = 0;
  for (let i = 0; i <= r; i++) for (let k = 0; k < s[arm].length; k++) sum += caseScore(s, arm, k, i);
  return sum / (s[arm].length * (r + 1));
}
