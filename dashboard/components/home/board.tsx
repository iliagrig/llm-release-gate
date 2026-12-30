"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { caseScore, meanAfter, type Story } from "./story";

const LETTERS = "ABCDEFGHIKLMNOPRSTUVWY";
const DIGITS = "0123456789";
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** What each cell is turning to, while it turns. */
const turning = new WeakMap<Element, string>();

/** Turns one cell to the next character: its upper half falls, then the new lower half lands. */
async function flip(cell: Element, to: string) {
  const [top, bottom, falling, landing] = cell.children as unknown as HTMLElement[];
  falling.dataset.c = bottom.dataset.c;
  top.dataset.c = landing.dataset.c = to;
  await falling.animate([{ transform: "none", visibility: "visible" }, { transform: "rotateX(-90deg)", visibility: "visible" }], { duration: 45, easing: "ease-in" }).finished;
  await landing.animate([{ transform: "rotateX(90deg)", visibility: "visible" }, { transform: "none", visibility: "visible" }], { duration: 50, easing: "ease-out" }).finished;
  bottom.dataset.c = to;
}

/** Turns a cell through a few characters to `to`. A new target while it turns replaces the old one. */
async function turn(cell: HTMLElement, to: string, delay: number) {
  const busy = turning.has(cell);
  turning.set(cell, to);
  if (busy) return;
  await wait(delay);
  const shown = () => (cell.children[1] as HTMLElement).dataset.c;
  for (let spins = 2 + (delay % 3); shown() !== turning.get(cell); spins--) {
    const target = turning.get(cell)!;
    const reel = DIGITS.includes(target) ? DIGITS : target === target.toUpperCase() ? LETTERS : LETTERS.toLowerCase();
    await flip(cell, spins > 0 ? reel[Math.floor(Math.random() * reel.length)] : target);
  }
  turning.delete(cell);
}

/** A row of split-flap cells, as on a station's board. The effect turns them; React only draws the first text. */
function Flaps({ text, cells, className = "" }: { text: string; cells: number; className?: string }) {
  const root = useRef<HTMLSpanElement>(null);
  const [first] = useState(text.padEnd(cells));
  useEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    [...root.current!.children].forEach((cell, i) => {
      const to = text.padEnd(cells)[i];
      if (still) for (const half of cell.children) (half as HTMLElement).dataset.c = to;
      else void turn(cell as HTMLElement, to, i * 22);
    });
  }, [text, cells]);
  return (
    <span ref={root} className={`flaps ${className}`}>
      {Array.from(first, (c, i) => (
        <span key={i}>
          {[0, 1, 2, 3].map((half) => (
            <i key={half} data-c={c} />
          ))}
        </span>
      ))}
    </span>
  );
}

/** A test's result: a tick, a cross, or the share of its score as a ring. */
function Mark({ score, delay }: { score: number; delay: number }) {
  const state = score >= 1 ? "passed" : score <= 0 ? "failed" : "mixed";
  return (
    <i className="mark" data-state={state} style={{ "--score": score, "--i": delay } as CSSProperties}>
      {state !== "mixed" && (
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round">
          <path d={state === "passed" ? "M4 8.5l2.75 2.75L12 5.5" : "M5 5l6 6M11 5l-6 6"} />
        </svg>
      )}
    </i>
  );
}

const VERDICT = {
  "not sure yet": { text: "NOT SURE", color: "text-[#ffc24d]", merge: "Needs more runs" },
  block: { text: "BLOCK", color: "text-[#ff7a66]", merge: "Merge blocked" },
  pass: { text: "PASS", color: "text-[#6fe3a0]", merge: "Merge" },
  unchanged: { text: "", color: "", merge: "" },
};

const percent = (score: number) => `${Math.round(score * 100)}%`;

/**
 * A pull request on a station board: its tests on the app as it is and with the change, the verdict, the merge button.
 * Decoration for the eye; the stops say the same in text.
 */
export function Board({ story, run, decided }: { story: Story; run: number; decided: boolean }) {
  const verdict = VERDICT[story.outcome];
  return (
    <div className="grid gap-1.5 rounded-xl border border-white/10 bg-[#0b1029] px-3.5 py-3 text-sm text-ink-2 shadow-[0_24px_60px_-12px_#060a20] md:gap-2.5 md:p-5 md:text-base tight:gap-1.5 tight:px-3.5 tight:py-3 tight:text-sm short:gap-1.5 short:px-3.5 short:py-3 short:text-sm">
      <div className="flex items-center gap-2">
        <Flaps text={story.title} cells={18} className="title" />
        <span className="text-ink-3 md:text-xl tight:text-base short:text-sm">#{story.pr}</span>
      </div>
      <div className="flex items-center gap-2 leading-tight whitespace-nowrap">
        <span className="flex items-center gap-1 rounded-full bg-[#238636] py-0.5 pr-2.5 pl-2 text-sm font-bold text-white short:text-xs">
          <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.8">
            <circle cx="4" cy="3.5" r="1.75" />
            <circle cx="4" cy="12.5" r="1.75" />
            <circle cx="12" cy="12.5" r="1.75" />
            <path d="M4 5.25v5.5M12 10.75V6.5a2 2 0 0 0-2-2H7.5M9.25 2.5l-2 2 2 2" />
          </svg>
          Open
        </span>
        <span>
          Pull request <span className="max-[22rem]:hidden short:hidden">to {story.app}</span>
        </span>
      </div>
      <div className="mt-1 flex justify-between gap-3 border-t border-white/15 pt-2 text-sm leading-tight md:pt-2.5 tight:pt-2 short:pt-1.5">
        <span>{story.base.length} tests</span>
        <span>{decided ? `${run} runs each` : `run ${run} of ${story.runs}`}</span>
      </div>
      {(["base", "cand"] as const).map((arm) => (
        <div key={arm} className="grid grid-cols-[4.25rem_1fr_auto] items-center gap-2 leading-tight min-[23rem]:grid-cols-[6.75rem_1fr_auto] md:grid-cols-[7.75rem_1fr_auto] md:gap-3 short:grid-cols-[4.25rem_1fr_auto] short:gap-2">
          <span className={arm === "base" ? "text-base-ink" : "text-cand-ink"}>{arm === "base" ? "Your app now" : "With the change"}</span>
          <span className="flex items-center justify-between gap-px">
            {story[arm].map((mean, k) => (
              <Mark key={`${story.pr} ${run} ${k}`} score={decided ? mean : caseScore(story, arm, k, run - 1)} delay={k} />
            ))}
          </span>
          <Flaps text={percent(meanAfter(story, arm, run - 1))} cells={3} />
        </div>
      ))}
      <div className="mt-1 flex items-center justify-between gap-3 border-t border-white/15 pt-2 md:pt-3 tight:pt-2 short:pt-1.5">
        <Flaps text={decided ? verdict.text : "TESTING"} cells={8} className={decided ? verdict.color : ""} />
        <span className="merge" data-outcome={decided ? story.outcome : undefined}>
          {decided ? verdict.merge : "Merge waits"}
        </span>
      </div>
    </div>
  );
}
