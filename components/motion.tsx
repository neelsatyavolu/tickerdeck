"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";

// Movement for the whole app (DESIGN.md, Motion). Everything here does nothing
// under Reduce Motion, and the end state is always the plain render, so a
// skipped animation never hides or misplaces anything.

/** --spring from tokens.css, for the Web Animations API, which can't read custom properties. */
const SPRING =
  "linear(0, 0.0503, 0.1665, 0.3098, 0.4554, 0.5889, 0.7032, 0.796, 0.868, 0.9213, 0.9591, 0.9846, 1.0005, 1.0096, 1.014, 1.0152, 1.0145, 1.0127, 1.0105, 1.0083, 1.0063, 1.0046, 1.0031, 1.002, 1.0012, 1.0006, 1.0002, 1, 1)";
const SPRING_MS = 420;
const CLOSE_MS = 220;

export function canAnimate(): boolean {
  return typeof Element !== "undefined" && typeof Element.prototype.animate === "function" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// useLayoutEffect warns while server rendering; the server has nothing to move.
const useBrowserLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Old wall-display browsers don't know linear() easing and would throw. */
function animate(el: Element, frames: Keyframe[], options: KeyframeAnimationOptions): Animation {
  try {
    return el.animate(frames, { duration: SPRING_MS, easing: SPRING, ...options });
  } catch {
    return el.animate(frames, { duration: SPRING_MS, ...options, easing: "ease-out" });
  }
}

/** One highlight that travels: the `[data-on]` child's `::before` starts where the last one's was. Use with the `glide` class. */
export function useGlide<T extends HTMLElement>(): RefObject<T | null> {
  const ref = useRef<T>(null);
  const last = useRef<HTMLElement | null>(null);
  // Every render: which child is on is only known from the DOM, and one query is cheap.
  useBrowserLayoutEffect(() => {
    const on = ref.current?.querySelector<HTMLElement>(":scope > [data-on]") ?? null;
    const from = last.current;
    last.current = on;
    if (!on || !from || on === from || !from.isConnected || !canAnimate()) return;
    const a = from.getBoundingClientRect();
    const b = on.getBoundingClientRect();
    if (!a.width || !b.width) return;
    animate(
      on,
      [
        { translate: `${a.left - b.left}px ${a.top - b.top}px`, width: `${a.width}px` },
        { translate: "0px 0px", width: `${b.width}px` },
      ],
      { pseudoElement: "::before" },
    );
  });
  return ref;
}

/** Slides children (each with a `data-key`) to their new places when they are re-sorted, resized, added or removed. */
export function useShuffle<T extends HTMLElement>(order: string): RefObject<T | null> {
  const ref = useRef<T>(null);
  const places = useRef(new Map<string, { x: number; y: number }>());
  useBrowserLayoutEffect(() => {
    const children = ([...(ref.current?.children ?? [])] as HTMLElement[]).filter((el) => el.dataset.key);
    const had = places.current;
    places.current = new Map(children.map((el) => [el.dataset.key ?? "", { x: el.offsetLeft, y: el.offsetTop }]));
    if (!had.size || !canAnimate()) return;
    for (const el of children) {
      const was = had.get(el.dataset.key ?? "");
      if (was === undefined) animate(el, [{ opacity: 0, translate: "0 6px" }, { opacity: 1, translate: "0 0" }], {});
      else if (was.x !== el.offsetLeft || was.y !== el.offsetTop) {
        const dy = Math.max(-window.innerHeight, Math.min(window.innerHeight, was.y - el.offsetTop));
        animate(el, [{ translate: `${was.x - el.offsetLeft}px ${dy}px` }, { translate: "0 0" }], {});
      }
    }
  }, [order]);
  return ref;
}

/** True while `open`, and for `ms` after it closes, so an exit can play. */
function usePresence(open: boolean, ms: number): boolean {
  const [held, setHeld] = useState(open);
  if (open && !held) setHeld(true);
  useEffect(() => {
    if (open || !held) return;
    const t = setTimeout(() => setHeld(false), canAnimate() ? ms : 0);
    return () => clearTimeout(t);
  }, [open, held, ms]);
  return open || held;
}

/** Unfolds and folds its children. They stay mounted until the fold ends, and are out of reach while closed. */
export function Reveal({ open, children, className, id }: { open: boolean; children: ReactNode; className?: string; id?: string }) {
  const mounted = usePresence(open, CLOSE_MS);
  // Opens a frame after mounting, so there is a closed state to unfold from.
  const [shown, setShown] = useState(open);
  const [settled, setSettled] = useState(open);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setShown(open);
      if (!open) setSettled(false);
    });
    const done = open ? setTimeout(() => setSettled(true), SPRING_MS + 40) : undefined;
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(done);
    };
  }, [open]);
  if (!mounted) return null;
  return (
    <div id={id} className="reveal" data-open={shown && open ? "" : undefined} data-settled={settled && open ? "" : undefined} inert={!open}>
      <div className={className}>{children}</div>
    </div>
  );
}

/** Eases to its content's new height when a switch or late data changes it, so what is below slides instead of jumping. Don't put a Reveal inside: that already moves. */
export function Steady({ children }: { children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = outer.current;
    const content = inner.current;
    if (!box || !content || typeof ResizeObserver === "undefined") return;
    let last: { width: number; height: number } | null = null;
    let running: Animation | undefined;
    const observer = new ResizeObserver(() => {
      const now = { width: content.offsetWidth, height: content.offsetHeight };
      const was = last;
      last = now;
      // A resized window should follow the window, not ease after it.
      if (!was || was.height === now.height || was.width !== now.width || !canAnimate()) return;
      const from = running?.playState === "running" ? box.offsetHeight : was.height;
      running?.cancel();
      running = animate(box, [{ height: `${from}px`, overflowY: "clip" }, { height: `${now.height}px`, overflowY: "clip" }], {});
    });
    observer.observe(content);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={outer}>
      <div ref={inner} style={{ display: "flow-root" }}>{children}</div>
    </div>
  );
}

const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

/** A figure whose digits roll to their new values. Screen readers get the plain text. */
export function Roll({ text }: { text: string }) {
  const chars = [...text];
  return (
    <>
      <span className="sr-only">{text}</span>
      <span className="roll" aria-hidden="true">
        {chars.map((c, i) =>
          // Keyed from the right, so the cents stay the cents when a figure gains a digit.
          /\d/.test(c) ? (
            <span key={chars.length - i} className="digit">
              <b>{c}</b>
              <i style={{ "--d": Number(c) } as React.CSSProperties}>{DIGITS.map((d) => <span key={d} style={{ display: "block" }}>{d}</span>)}</i>
            </span>
          ) : (
            <span key={chars.length - i}>{c}</span>
          ),
        )}
      </span>
    </>
  );
}

const lerpAt = (ys: number[], f: number) => {
  const at = f * (ys.length - 1);
  const lo = Math.floor(at);
  const hi = Math.min(ys.length - 1, lo + 1);
  return ys[lo] + (ys[hi] - ys[lo]) * (at - lo);
};

/**
 * A chart line that moves to new values instead of being redrawn. Give it the
 * line's pixel heights; when `id` changes it eases from the old shape to the
 * new one, whatever their lengths.
 */
export function useMorph(ys: number[], id: string): number[] {
  const [frame, setFrame] = useState<{ id: string; ys: number[] } | null>(null);
  const drawn = useRef<{ id: string; ys: number[] } | null>(null);
  const target = useRef(ys);
  useBrowserLayoutEffect(() => {
    target.current = ys;
    if (drawn.current?.id === id) drawn.current = { id, ys };
  });
  useBrowserLayoutEffect(() => {
    const from = drawn.current?.ys ?? null;
    drawn.current = { id, ys: target.current };
    if (!from || from.length < 2 || target.current.length < 2 || !canAnimate()) return;
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, Math.max(0, (now - start) / SPRING_MS));
      const eased = 1 - (1 - k) ** 4;
      const to = target.current;
      setFrame(k < 1 ? { id, ys: to.map((y, i) => { const a = lerpAt(from, i / (to.length - 1)); return a + (y - a) * eased; }) } : null);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    step(start);
    return () => cancelAnimationFrame(raf);
  }, [id]);
  return frame?.id === id && frame.ys.length === ys.length ? frame.ys : ys;
}
