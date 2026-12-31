"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Board } from "./board";
import type { Box, Railway, Tags } from "./scene";
import { steps } from "./steps";
import { atGate, BLOCK, meanAfter, PASS, runAt, STOPS, storyAt, UNSURE, type Story } from "./story";

/** The page's position between 0 and STOPS - 1. */
function position(stops: HTMLElement[]) {
  const tops = stops.map((s) => s.getBoundingClientRect().top);
  const i = tops.findLastIndex((top) => top <= 0);
  if (i < 0) return 0;
  return i === stops.length - 1 ? i : i - tops[i] / (tops[i + 1] - tops[i]);
}

/**
 * What the page shows at a position, on its way to the stop `target` if there is one. Between two stops no text shows
 * (`stop` is null) and the picture has the screen.
 */
function viewAt(p: number, target: number | null = null) {
  const near = Math.round(p);
  const story = storyAt(p);
  const decided = atGate(p);
  return {
    near,
    stop: Math.abs(p - near) < 0.3 && near === (target ?? near) ? near : null,
    board: p > 0.5 && p < 5.5,
    story,
    decided,
    run: decided ? story.runs : runAt(p) + 1,
  };
}

const LINE = [
  { id: "top", name: "Start" },
  { id: "tests", name: "Same tests" },
  { id: "again", name: "Five runs" },
  { id: "block", name: "Block" },
  { id: "not-sure", name: "Not sure yet" },
  { id: "pass", name: "Pass" },
  { id: "go", name: "Set it up" },
];

/** The page as a line map: main's track and the request's join at the gate, and a train marks where the reader is. */
function LineMap({ near }: { near: number }) {
  const y = (i: number) => 14 + 40 * i;
  return (
    <nav aria-label="This page" className="absolute top-1/2 right-5 hidden -translate-y-1/2 rounded-2xl bg-paper/70 px-2 py-2.5 lg:block short:hidden">
      <svg aria-hidden viewBox="0 0 32 268" className="absolute top-2.5 right-2 h-[268px] w-8" fill="none" strokeWidth="3" strokeLinecap="round">
        <path d={`M9 ${y(0)}V${y(3) - 26}C9 ${y(3) - 10} 16 ${y(3) - 16} 16 ${y(3)}`} stroke="var(--base-ink)" />
        <path d={`M23 ${y(0)}V${y(3) - 26}C23 ${y(3) - 10} 16 ${y(3) - 16} 16 ${y(3)}`} stroke="var(--cand-ink)" />
        <path d={`M16 ${y(3)}V${y(6)}`} stroke="var(--ink-2)" />
      </svg>
      <ol>
        {LINE.map(({ id, name }, i) => (
          <li key={id} className="h-10 last:h-7">
            <a href={`#${id}`} aria-current={near === i ? "step" : undefined} className="group relative flex h-7 w-8 items-center justify-center rounded-full">
              <span className={`h-3 rounded-full border-[3px] border-ink bg-paper group-hover:bg-ink ${i < 3 ? "w-[26px]" : "w-3"}`} />
              <span
                className={`absolute right-full mr-3 rounded-full bg-paper/80 px-3 py-0.5 text-sm whitespace-nowrap transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 ${
                  near === i ? "" : "opacity-0"
                }`}
              >
                {name}
              </span>
            </a>
          </li>
        ))}
      </ol>
      <span aria-hidden className="line-train" />
    </nav>
  );
}

function Stop({ i, on, board = true, children }: { i: number; on: number | null; board?: boolean; children: ReactNode }) {
  return (
    <section id={LINE[i].id} data-stop data-on={on === i || undefined} className="min-h-[170svh] last:min-h-svh">
      <div
        className={`sticky top-0 flex h-svh max-w-[29rem] in-data-held:fixed in-data-held:inset-x-4 sm:in-data-held:inset-x-6 lg:in-data-held:inset-x-16 flex-col items-start justify-end pt-(--header) pb-6 md:pb-0 short:justify-center short:pb-0 ${
          board ? "md:justify-start md:pt-[26rem] tight:pt-[19.5rem] short:max-w-[19rem] short:pt-(--header)" : "md:pb-16 lg:justify-center lg:pb-0 short:max-w-[36rem]"
        }`}
      >
        {children}
      </div>
    </section>
  );
}

/** A headline whose words rise one after another when its stop comes up. */
function Words({ text }: { text: string }) {
  return text.split(" ").map((word, i) => (
    <span key={i}>
      {i > 0 && " "}
      <span data-rise className="inline-block" style={{ "--i": i } as CSSProperties}>
        {word}
      </span>
    </span>
  ));
}

function H2({ children }: { children: string }) {
  return (
    <h2 className="font-display text-[2.5rem] leading-none font-extrabold tracking-[-0.035em] text-balance md:text-[4rem] tight:text-[2.75rem] small:text-[1.75rem] short:text-[1.75rem]">
      <Words text={children} />
    </h2>
  );
}

function P({ i = 4, children }: { i?: number; children: ReactNode }) {
  return (
    <p data-rise style={{ "--i": i } as CSSProperties} className="mt-4 text-ink-2 text-pretty md:mt-5 md:text-[1.1875rem] md:leading-relaxed tight:mt-3.5 tight:text-[1.0625rem] tight:leading-normal small:mt-3 small:text-base small:leading-normal">
      {children}
    </p>
  );
}

/** The board's numbers, for readers who cannot see it. */
function Scores({ story, run }: { story: Story; run: number }) {
  const percent = (arm: "base" | "cand") => `${+(meanAfter(story, arm, run - 1) * 100).toFixed(1)}%`;
  return (
    <p className="sr-only">
      Score after {run} {run === 1 ? "run" : "runs"}: your app now {percent("base")}, with the change {percent("cand")}.
    </p>
  );
}

/** Counts up to `to` one by one, so that the board shows each run, and back at once. */
function useRuns(to: number) {
  const [run, setRun] = useState(to);
  useEffect(() => {
    if (run === to) return;
    const timer = setTimeout(() => setRun(run < to ? run + 1 : to), run < to ? 350 : 0);
    return () => clearTimeout(timer);
  }, [run, to]);
  return run;
}

/** The first screen's board plays a whole check once, so the page shows what the product does before any scrolling. */
function FirstBoard({ shown }: { shown: boolean }) {
  const [run, setRun] = useState(0); // 0: still above the window; past the last run: decided
  useEffect(() => {
    if (run > BLOCK.runs) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(() => setRun((r) => (still ? BLOCK.runs + 1 : r + 1)), run === 0 ? 0 : run === 1 ? 1600 : 650);
    return () => clearTimeout(timer);
  }, [run]);
  return (
    <div aria-hidden data-first data-shown={(shown && run > 0) || undefined} className="board-hanger">
      <Board story={BLOCK} run={Math.min(BLOCK.runs, Math.max(1, run))} decided={run > BLOCK.runs} />
    </div>
  );
}

/** The names in the picture, the trains' the same as on the board; the scene moves them. */
const TAGS: Record<keyof Tags, string> = {
  base: "Your app now",
  cand: "With the change",
  gate: "AgentiCI",
  passed: "This test passes",
  failed: "The same test fails",
};

/** Which part of each picture a narrow window shows, in per cent from the left: at the verdicts, the signal. */
const CROP = [72, 72, 72, 63, 85, 44, 72];

/** An element's place in the window once its transition is over. */
function atRest(el: HTMLElement): Box {
  const parent = el.offsetParent?.getBoundingClientRect() ?? { left: 0, top: 0 };
  const [left, top] = [parent.left + el.offsetLeft, parent.top + el.offsetTop];
  return { left, top, right: left + el.offsetWidth, bottom: top + el.offsetHeight };
}

/** The boards and the text that show, with the line map's label: the scene's names keep clear of them. */
const coversIn = (root: HTMLElement) => ({
  boards: Array.from(root.querySelectorAll<HTMLElement>(".board-hanger[data-shown]"), atRest),
  text: Array.from(root.querySelectorAll<HTMLElement>("[data-on] > div > :not(.sr-only), nav [aria-current] > :last-child"), atRest).filter((box) => box.right > box.left),
});

const TICKET = "ticket-button inline-flex min-h-13 items-center px-8 font-bold";

/**
 * The home page's story: a model railway behind the text that the scroll moves through the runs of one pull request, its
 * verdict and those of two more. The scene loads after the page. Without WebGL, or on a device too slow for it, pictures of the scene
 * (public/home, one per stop) take its place: retake them when the scene changes.
 */
export function WinterLine() {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const tags = useRef<HTMLDivElement>(null);
  const railway = useRef<Railway>(undefined);
  const [scene, setScene] = useState<"loading" | "live" | "pictures">("loading");
  const [view, setView] = useState(() => viewAt(0));

  // Before the browser paints: the page may open at any stop, and the server sent the first one.
  useLayoutEffect(() => {
    const el = root.current!;
    const stops = [...el.querySelectorAll<HTMLElement>("[data-stop]")];
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let gone = false;
    const drop = () => {
      railway.current?.dispose();
      railway.current = undefined;
    };
    const update = () => {
      const p = still ? Math.round(position(stops)) : position(stops);
      el.style.setProperty("--at", String(p));
      railway.current?.go(p);
      const next = viewAt(p, walk.target());
      setView((v) => ((Object.keys(next) as (keyof typeof next)[]).every((k) => v[k] === next[k]) ? v : next));
    };
    const walk = steps(el, stops, still, update);
    update();
    const onPointer = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && !still) railway.current?.lean(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5);
    };
    const pictures = () => {
      drop();
      update();
      setScene("pictures");
    };
    const webgl = document.createElement("canvas").getContext("webgl2");
    (webgl ? import("./scene") : Promise.reject())
      .then((m) => {
        if (gone) return;
        const named = Object.fromEntries(Array.from(tags.current!.children, (el) => [(el as HTMLElement).dataset.tag, el])) as Tags;
        railway.current = m.railway(canvas.current!, named, { still, onSlow: pictures, covers: () => coversIn(el) });
        update();
        setScene("live");
      })
      .catch(() => !gone && pictures());
    addEventListener("scroll", update, { passive: true });
    addEventListener("resize", update);
    addEventListener("pointermove", onPointer);
    return () => {
      gone = true;
      drop();
      walk.dispose();
      removeEventListener("scroll", update);
      removeEventListener("resize", update);
      removeEventListener("pointermove", onPointer);
    };
  }, []);

  useEffect(() => railway.current?.name(), [view, scene]);

  const { near, stop: on, story, run, decided } = view;
  const played = useRuns(run);
  return (
    <div ref={root} data-winter data-live={scene !== "loading" || undefined} className="relative -mt-(--header)">
      <div aria-hidden className="winter-sky sticky top-0 h-lvh overflow-hidden">
        <canvas
          ref={canvas}
          className={`absolute inset-0 size-full transition-opacity duration-700 ${scene === "live" ? "" : "opacity-0"}`}
        />
        {scene === "pictures" &&
          Array.from({ length: STOPS }, (_, i) => i)
            .filter((i) => Math.abs(i - near) < 2)
            .map((i) => (
              // eslint-disable-next-line @next/next/no-img-element -- decoration behind the text, cropped by CSS
              <img
                key={i}
                src={`/home/${i}.webp`}
                alt=""
                style={{ objectPosition: `${CROP[i]}% 50%` }}
                className={`absolute inset-0 size-full object-cover transition-opacity duration-500 max-md:h-[90%] ${i >= 3 && i <= 5 ? "max-lg:top-[20%] max-lg:mask-t-from-80%" : ""} ${i === near ? "" : "opacity-0"}`}
              />
            ))}
        <div className="winter-veil absolute inset-0" />
        <div ref={tags} hidden={scene === "pictures"}>
          {Object.entries(TAGS).map(([tag, name]) => (
            <span key={tag} data-tag={tag} className="tag">
              {name}
            </span>
          ))}
        </div>
      </div>
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-40 bg-linear-to-t from-paper" />

      <div className="relative -mt-[100lvh] px-4 sm:px-6 lg:px-16">
        <Stop i={0} on={on} board={false}>
          <h1 className="font-display text-[2.375rem] leading-[0.96] font-extrabold tracking-[-0.04em] text-balance md:text-[clamp(3.25rem,5vw,4.75rem)] lg:max-xl:max-w-[21rem] small:text-[2rem] short:max-w-none short:text-[2rem]">
            <Words text="Catch pull requests that make your AI app worse" />
          </h1>
          <P i={8}>
            AgentiCI is a GitHub Action. It runs your tests before and after each change to the prompt, model or code. If they show the app
            got worse, the pull request&rsquo;s check fails.
          </P>
          <div data-rise style={{ "--i": 10 } as CSSProperties} className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3 md:mt-7">
            <Link href="/docs/start" className={TICKET}>
              Get started
            </Link>
            <Link href="/docs/how-it-works" className="py-2 font-bold underline decoration-2 underline-offset-[6px] hover:decoration-lantern">
              How it works
            </Link>
          </div>
        </Stop>
        <Stop i={1} on={on}>
          <H2>It tests both versions</H2>
          <P>
            Say your app is an assistant that books rooms, and a pull request shortens its prompt. AgentiCI runs your tests on both
            versions. Each test is a request, with what the assistant should do. A green lamp is a pass.
          </P>
          <Scores story={BLOCK} run={1} />
        </Stop>
        <Stop i={2} on={on}>
          <H2>Then it runs them again</H2>
          <P>
            A language model answers differently each time, so one failed test can be bad luck. Here the shorter prompt lost a rule: three
            tests that pass on your app now fail with the change, in all five runs.
          </P>
          <Scores story={BLOCK} run={BLOCK.runs} />
        </Stop>
        <Stop i={3} on={on}>
          <H2>Worse? Block</H2>
          <P>
            The score fell from 80% to 50%, so the check on the pull request fails. Make the check required, and GitHub refuses the merge.
          </P>
          <Scores story={BLOCK} run={BLOCK.runs} />
        </Stop>
        <Stop i={4} on={on}>
          <H2>Too close to call? Run more</H2>
          <P>
            This one fixes typos in a support chat. The rings are tests that pass in some runs and fail in others, so a loss of more than
            the 5 points you allow is still possible. The check fails, and the comment asks for more runs.
          </P>
          <Scores story={UNSURE} run={UNSURE.runs} />
        </Stop>
        <Stop i={5} on={on}>
          <H2>As good? Merge</H2>
          <P>
            This one moves an invoice reader to a newer model. After 11 runs the two scores are within a point of each other, and you
            allow 5, so the check passes.
          </P>
          <Scores story={PASS} run={PASS.runs} />
        </Stop>
        <Stop i={6} on={on} board={false}>
          <H2>Add it to your repository</H2>
          <P i={6}>
            You write the tests and add the GitHub Action. The verdict comes as a comment on the pull request, with both scores and up to
            five tests that got worse. Read the comments on these made-up requests in{" "}
            <Link href="/docs/how-it-works#four-example-pull-requests" className="text-ink underline underline-offset-4">
              How it works
            </Link>
            .
          </P>
          <div data-rise style={{ "--i": 8 } as CSSProperties} className="mt-7">
            <Link href="/docs/start" className={TICKET}>
              Get started
            </Link>
          </div>
        </Stop>
      </div>

      {/* Above the text, which passes under the board. The frame spans the story, so its content stays in the window. */}
      <div className="pointer-events-none absolute inset-0">
        <div className="sticky top-0 h-svh">
          <div aria-hidden data-shown={view.board || undefined} className="board-hanger">
            <Board story={story} run={decided ? run : played} decided={decided} />
          </div>
          <FirstBoard shown={near === 0} />
          <div className="pointer-events-auto contents">
            <LineMap near={near} />
          </div>
        </div>
      </div>
    </div>
  );
}
