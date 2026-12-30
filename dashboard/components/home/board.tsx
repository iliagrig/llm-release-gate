"use client";

import { useEffect, useRef, useState } from "react";
import { caseScore, type Story } from "./story";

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
    const reel = DIGITS.includes(target) ? DIGITS : LETTERS;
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

const VERDICT = {
  "not sure yet": { text: "NOT SURE", color: "text-[#ffc24d]" },
  block: { text: "BLOCK", color: "text-[#ff7a66]" },
  pass: { text: "PASS", color: "text-[#6fe3a0]" },
  unchanged: { text: "", color: "" },
};

/**
 * The station board that hangs over the text: the pull request on stage, a lamp per case and the mean score of both
 * versions, the run and the verdict. Decoration for the eye; the stops say the same in text.
 */
export function Board({ story, run, decided, scores }: { story: Story; run: number; decided: boolean; scores: [string, string] }) {
  const verdict = VERDICT[story.outcome];
  return (
    <div className="grid gap-2 rounded-xl border border-white/10 bg-[#0b1029] p-3.5 text-sm text-ink-2 shadow-[0_24px_60px_-12px_#060a20] md:gap-2.5 md:p-5 md:text-base">
      <Flaps text={story.board} cells={16} />
      {(["base", "cand"] as const).map((arm, a) => (
        <div key={arm} className="grid grid-cols-[3.75rem_1fr_auto] items-center gap-2 md:grid-cols-[4.25rem_1fr_auto] md:gap-3">
          <span className={arm === "base" ? "text-base-ink" : "text-cand-ink"}>{arm === "base" ? "main" : "request"}</span>
          <span className="flex items-center justify-between">
            {story[arm].map((mean, k) => (
              <i
                key={k}
                className="bulb"
                data-worse={(decided && arm === "cand" && story.cand[k] < story.base[k]) || undefined}
                style={{ "--level": decided ? mean : caseScore(story, arm, k, run - 1), "--i": k } as React.CSSProperties}
              />
            ))}
          </span>
          <Flaps text={scores[a]} cells={5} />
        </div>
      ))}
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2">
          run <Flaps text={String(run).padStart(2)} cells={2} />
        </span>
        <Flaps text={decided ? verdict.text : "RUNNING"} cells={8} className={decided ? verdict.color : ""} />
      </div>
    </div>
  );
}
