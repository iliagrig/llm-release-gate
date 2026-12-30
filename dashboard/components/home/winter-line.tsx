"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Board } from "./board";
import type { Railway } from "./scene";
import { atGate, BLOCK, meanAfter, PASS, runAt, STOPS, storyAt, UNSURE, type Story } from "./story";

/** The page's position between 0 and STOPS - 1. Each stop holds for a while, then the scroll moves on to the next. */
function position(stops: HTMLElement[]) {
  const tops = stops.map((s) => s.getBoundingClientRect().top);
  const i = tops.findLastIndex((top) => top <= 0);
  if (i < 0) return 0;
  if (i === stops.length - 1) return i;
  const q = -tops[i] / (tops[i + 1] - tops[i]);
  return i + (q < 0.22 ? q * 0.4 : 0.088 + ((q - 0.22) / 0.78) * 0.912);
}

/** What the page shows at a position. Between two stops no text shows (`stop` is null) and the picture has the screen. */
function viewAt(p: number) {
  const near = Math.round(p);
  const story = storyAt(p);
  const decided = atGate(p);
  return {
    near,
    stop: Math.abs(p - near) < 0.3 ? near : null,
    board: p > 0.5 && p < 5.5,
    story,
    decided,
    run: decided ? story.runs : runAt(p) + 1,
  };
}

const LINE = [
  { id: "top", name: "Start" },
  { id: "tests", name: "Same tests" },
  { id: "again", name: "Again" },
  { id: "not-sure", name: "Not sure yet" },
  { id: "block", name: "Block" },
  { id: "pass", name: "Pass" },
  { id: "go", name: "Your line" },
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
        className={`sticky top-0 flex h-svh max-w-[29rem] flex-col items-start justify-end pt-(--header) pb-10 md:pb-0 short:justify-center short:pb-0 ${
          board ? "md:justify-start md:pt-[21rem] short:max-w-[19rem] short:pt-(--header)" : "md:justify-center short:max-w-[36rem]"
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
    <h2 className="font-display text-[2.5rem] leading-none font-extrabold tracking-[-0.035em] text-balance md:text-[4rem] short:text-[1.75rem]">
      <Words text={children} />
    </h2>
  );
}

function P({ i = 4, children }: { i?: number; children: ReactNode }) {
  return (
    <p data-rise style={{ "--i": i } as CSSProperties} className="mt-4 text-ink-2 text-pretty md:mt-5 md:text-[1.1875rem] md:leading-relaxed">
      {children}
    </p>
  );
}

const score = (story: Story, arm: "base" | "cand", run: number) => meanAfter(story, arm, run - 1).toFixed(3);

/** The board's numbers, for readers who cannot see it. */
function Scores({ story, run }: { story: Story; run: number }) {
  return (
    <p className="sr-only">
      Mean score after {run} {run === 1 ? "run" : "runs"} of each version: main {score(story, "base", run)}, request {score(story, "cand", run)}.
    </p>
  );
}

const TICKET = "ticket-button inline-flex min-h-13 items-center px-8 font-bold";

/**
 * The home page's story: a model railway behind the text that the scroll moves through one pull request, its runs and
 * three verdicts. The scene loads after the page. Without WebGL, or on a device too slow for it, pictures of the scene
 * (public/home, one per stop) take its place: retake them when the scene changes.
 */
export function WinterLine() {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [scene, setScene] = useState<"loading" | "live" | "pictures">("loading");
  const [view, setView] = useState(() => viewAt(0));

  useEffect(() => {
    const el = root.current!;
    const stops = [...el.querySelectorAll<HTMLElement>("[data-stop]")];
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let railway: Railway | undefined;
    let gone = false;
    const drop = () => {
      railway?.dispose();
      railway = undefined;
    };
    const onScroll = () => {
      const p = still ? Math.round(position(stops)) : position(stops);
      el.style.setProperty("--at", String(p));
      railway?.go(p);
      const next = viewAt(p);
      setView((v) => ((Object.keys(next) as (keyof typeof next)[]).every((k) => v[k] === next[k]) ? v : next));
    };
    const onPointer = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && !still) railway?.lean(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5);
    };
    const pictures = () => {
      drop();
      onScroll();
      setScene("pictures");
    };
    const webgl = document.createElement("canvas").getContext("webgl2");
    (webgl ? import("./scene") : Promise.reject())
      .then((m) => {
        if (gone) return;
        railway = m.railway(canvas.current!, { still, onSlow: pictures });
        onScroll();
        setScene("live");
      })
      .catch(() => !gone && pictures());
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    addEventListener("pointermove", onPointer);
    return () => {
      gone = true;
      drop();
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", onScroll);
      removeEventListener("pointermove", onPointer);
    };
  }, []);

  const { near, stop: on, story, run, decided } = view;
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
                className={`absolute inset-0 size-full object-cover object-[72%_50%] transition-opacity duration-500 max-md:h-[90%] ${i === near ? "" : "opacity-0"}`}
              />
            ))}
        <div className="winter-veil absolute inset-0" />
      </div>
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-40 bg-linear-to-t from-paper" />

      <div className="relative -mt-[100lvh] px-4 sm:px-6 lg:px-16">
        <Stop i={0} on={on} board={false}>
          <h1 className="font-display text-[2.75rem] leading-[0.96] font-extrabold tracking-[-0.04em] text-balance md:text-[clamp(3.5rem,5.6vw,5.25rem)] short:text-[2rem]">
            <Words text="Did this pull request make your LLM app worse?" />
          </h1>
          <P i={9}>AgentiCI runs the version on main and the version in the request on the same tests, and answers on the pull request.</P>
          <div data-rise style={{ "--i": 11 } as CSSProperties} className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link href="/docs/start" className={TICKET}>
              Get started
            </Link>
            <Link href="/docs/how-it-works" className="py-2 font-bold underline decoration-2 underline-offset-[6px] hover:decoration-lantern">
              How it works
            </Link>
          </div>
        </Stop>
        <Stop i={1} on={on}>
          <H2>Both take the same tests</H2>
          <P>
            Each lamp is one test case, lit when the version passes it. This request only fixes typos in a prompt, yet it scores 10
            points lower.
          </P>
          <Scores story={UNSURE} run={1} />
        </Stop>
        <Stop i={2} on={on}>
          <H2>Then they run again</H2>
          <P>A language model answers differently each time. After five runs, most of the gap is gone.</P>
          <Scores story={UNSURE} run={UNSURE.runs} />
        </Stop>
        <Stop i={3} on={on}>
          <H2>Not sure yet</H2>
          <P>
            The request could still be more than 5 points worse, the loss this project accepts. Both trains wait, and the comment says how
            many runs a pass needs.
          </P>
          <Scores story={UNSURE} run={UNSURE.runs} />
        </Stop>
        <Stop i={4} on={on}>
          <H2>Block</H2>
          <P>
            The next request shortens the prompt and loses a rule. Three cases that passed on main fail in every run, so main keeps the
            line.
          </P>
          <Scores story={BLOCK} run={BLOCK.runs} />
        </Stop>
        <Stop i={5} on={on}>
          <H2>Pass</H2>
          <P>
            This one moves to a newer model. One case lost a field in 2 of 11 runs, less than the accepted loss, so the request takes the
            line.
          </P>
          <Scores story={PASS} run={PASS.runs} />
        </Stop>
        <Stop i={6} on={on} board={false}>
          <H2>Put a gate on your main line</H2>
          <P i={7}>
            The verdict arrives as a comment with both scores and up to five cases that got worse. Read the comments on these made-up
            requests in{" "}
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
            <Board story={story} run={run} decided={decided} scores={[score(story, "base", run), score(story, "cand", run)]} />
          </div>
          <div className="pointer-events-auto contents">
            <LineMap near={near} />
          </div>
        </div>
      </div>
    </div>
  );
}
