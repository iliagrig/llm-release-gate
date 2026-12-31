import { glide } from "./motion";

/**
 * Tells a new turn of the wheel or swipe on a trackpad from the rest of the last one: a trackpad sends events for a second
 * or more after the fingers have left it, smaller and smaller.
 */
export function wheelGestures() {
  let [start, last, size, low, same, dir] = [-Infinity, -Infinity, 0, 0, 0, 0];
  return (time: number, delta: number): boolean => {
    const now = Math.abs(delta);
    same = now === size ? same + 1 : 0;
    low = time - start < 400 ? now : Math.min(low, now); // a swipe grows at first
    const fresh =
      time - last > 160 ||
      Math.sign(delta) !== dir ||
      now > low * 2 + 12 || // it had faded and grows again
      (time - start > 900 && now >= 50 && same > 1); // a mouse wheel that keeps turning
    [last, size, dir] = [time, now, Math.sign(delta)];
    if (fresh) [start, low, same] = [time, now, 0];
    return fresh;
  };
}

export type Steps = {
  /** The stop that the page is moving to, or null while it rests. */
  target(): number | null;
  go(stop: number): void;
  dispose(): void;
};

/**
 * Moves the page from stop to stop: a swipe, a turn of the wheel or a key press is one stop, however strong it is, and the
 * page does not rest between two. Past the last stop the page scrolls as usual. So it does everywhere when a stop's text
 * is taller than the window, or nobody could read the rest. Sets `data-steps` on `root` where the page moves this way,
 * `data-held` while the texts stay in place and `data-snap` for the first frames, so that the texts the server sent in
 * their own places do not fade on top of each other. Calls `changed` when the page sets out and when it arrives.
 */
export function steps(root: HTMLElement, stops: HTMLElement[], still: boolean, changed: () => void): Steps {
  const last = stops.length - 1;
  const top = (i: number) => stops[i].getBoundingClientRect().top + scrollY;
  const fits = () =>
    stops.every((stop) => {
      const box = stop.firstElementChild!;
      const text = [...box.querySelectorAll<HTMLElement>(":scope > :not(.sr-only)")];
      const end = text[text.length - 1];
      return text[0].offsetTop >= 0 && end.offsetTop + end.offsetHeight <= box.clientHeight;
    });

  let on = fits();
  let target: number | null = null;
  let rest: number | null = null; // the stop where the page rests
  let frame = 0;
  let speed = 0; // of the page's own move, in pixels per ms

  const hold = () => {
    root.toggleAttribute("data-steps", on);
    root.toggleAttribute("data-held", on && (target !== null || scrollY < top(last) - 1));
  };

  const arrive = (i: number) => {
    scrollTo({ top: top(i), behavior: "instant" });
    [target, rest, speed] = [null, i, 0];
    hold();
    changed();
  };
  const go = (i: number) => {
    cancelAnimationFrame(frame);
    if (still) return arrive(i);
    target = i;
    hold();
    changed();
    const from = scrollY;
    const way = top(i) - from;
    const ms = 1200 * Math.min(2, Math.sqrt(Math.abs(way) / (1.7 * innerHeight)));
    const start = performance.now();
    const first = speed * ms;
    const move = (now: number) => {
      const t = Math.max(0, (now - start) / ms);
      if (!(t < 1)) return arrive(i);
      scrollTo({ top: from + glide(way, first, t), behavior: "instant" });
      speed = (glide(way, first, t + 0.001) - glide(way, first, t)) / (0.001 * ms);
      frame = requestAnimationFrame(move);
    };
    frame = requestAnimationFrame(move);
  };

  /** The stop that a gesture leads to, or null where the page scrolls as usual. */
  const next = (dir: number): number | null => {
    if (!on) return null;
    if (target !== null) return stops[target + dir] ? target + dir : null;
    if (scrollY > top(last) + 1) return null;
    const i = dir > 0 ? stops.findIndex((_, k) => top(k) > scrollY + 2) : stops.findLastIndex((_, k) => top(k) < scrollY - 2);
    return i < 0 ? null : i;
  };
  const step = (dir: number) => {
    const i = next(dir);
    if (i !== null) go(i);
  };

  const isNew = wheelGestures();
  let wheel = { held: false, moved: 0 };
  const onWheel = (e: WheelEvent) => {
    if (e.ctrlKey || !e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    const delta = e.deltaY * [1, 16, innerHeight][e.deltaMode];
    const dir = Math.sign(delta);
    if (isNew(e.timeStamp, delta)) wheel = { held: e.cancelable && (target !== null || next(dir) !== null), moved: 0 };
    if (!wheel.held) return;
    if (e.cancelable) e.preventDefault();
    const before = wheel.moved;
    wheel.moved += Math.abs(delta);
    if (before < 4 && wheel.moved >= 4) step(dir); // less is a finger that only rests on the trackpad
  };

  let touch: { x: number; y: number; held?: boolean; done?: boolean } | null = null;
  const onTouchStart = (e: TouchEvent) => {
    touch = e.touches.length === 1 && (visualViewport?.scale ?? 1) < 1.01 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
  };
  const onTouchMove = (e: TouchEvent) => {
    if (!touch) return;
    const [dx, dy] = [touch.x - e.touches[0].clientX, touch.y - e.touches[0].clientY];
    touch.held ??= e.cancelable && Math.abs(dy) > Math.abs(dx) && (target !== null || next(Math.sign(dy)) !== null);
    if (!touch.held) return;
    e.preventDefault();
    if (touch.done || Math.abs(dy) < 20) return;
    touch.done = true;
    step(Math.sign(dy));
  };
  const onTouchEnd = (e: TouchEvent) => {
    if (e.touches.length) return;
    touch = null;
    settleSoon();
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).closest?.("input, textarea, select, button")) return;
    const dir = { ArrowDown: 1, PageDown: 1, " ": e.shiftKey ? -1 : 1, ArrowUp: -1, PageUp: -1 }[e.key];
    if (!dir || next(dir) === null) return;
    e.preventDefault();
    if (!(e.repeat && target !== null)) step(dir);
  };

  /** Links to a stop, and focus that moves into another stop's text. */
  const onClick = (e: MouseEvent) => {
    const link = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
    const i = link && !e.metaKey && !e.ctrlKey && !e.shiftKey ? stops.findIndex((s) => `#${s.id}` === link.hash) : -1;
    if (!on || i < 0) return;
    e.preventDefault();
    history.pushState(null, "", link!.hash);
    go(i);
  };
  const onFocus = (e: FocusEvent) => {
    const i = stops.findIndex((s) => s.contains(e.target as Node));
    if (on && i >= 0 && i !== (target ?? rest) && (e.target as Element).matches(":focus-visible")) go(i);
  };

  // What moves the page past us (the scrollbar, a swipe from below) ends at the nearest stop.
  const settle = () => {
    opened = true;
    if (!on || target !== null || touch) return;
    if (scrollY >= top(last) - 1) {
      rest = null;
      return;
    }
    const away = stops.map((_, i) => Math.abs(top(i) - scrollY));
    const i = away.indexOf(Math.min(...away));
    if (away[i] > 2) go(i);
    else rest = i;
  };
  const ends = "onscrollend" in window;
  let opened = false; // the browser may open the page between two stops, or scroll to the reader's place a moment later
  let timer = window.setTimeout(settle, 200);
  const settleSoon = () => {
    if (ends && opened) return;
    clearTimeout(timer);
    timer = window.setTimeout(settle, 200);
  };
  const onScroll = () => {
    hold();
    settleSoon();
  };
  const onResize = () => {
    on = fits();
    if (on && target === null && rest !== null) arrive(rest);
    else hold();
  };

  const off = new AbortController();
  const { signal } = off;
  addEventListener("wheel", onWheel, { passive: false, signal });
  addEventListener("touchstart", onTouchStart, { passive: true, signal });
  addEventListener("touchmove", onTouchMove, { passive: false, signal });
  addEventListener("touchend", onTouchEnd, { signal });
  addEventListener("touchcancel", onTouchEnd, { signal });
  addEventListener("keydown", onKey, { signal });
  addEventListener("scroll", onScroll, { passive: true, signal });
  addEventListener("resize", onResize, { signal });
  if (ends) document.addEventListener("scrollend", settle, { signal });
  root.addEventListener("click", onClick, { signal });
  root.addEventListener("focusin", onFocus, { signal });
  root.toggleAttribute("data-snap", true);
  requestAnimationFrame(() => requestAnimationFrame(() => root.toggleAttribute("data-snap", false)));
  hold();

  return {
    target: () => target,
    go,
    dispose() {
      off.abort();
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    },
  };
}
