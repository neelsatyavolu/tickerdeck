"use client";

import { useEffect, useState } from "react";

export type LoadStep = { label: string; done: boolean; blocking?: boolean };

/** The shape of the page that is coming, so nothing jumps when it arrives. */
export type Shape = "split" | "figures" | "rows" | "cards";

type Props = {
  title: string;
  steps: LoadStep[];
  children: React.ReactNode;
  shape?: Shape;
  /** Reveal anyway after this long, so one slow source never blocks the page. */
  maxWaitMs?: number;
};

// Keeps the page laid out (so charts measure their width) but invisible until
// essential steps are done, showing blocks in its place meanwhile. Once revealed
// it stays revealed; give it a `key` to run again for a different page.
const HIDDEN: React.CSSProperties = { visibility: "hidden", maxHeight: 0, overflow: "hidden" };

const Rows = ({ n }: { n: number }) => <div className="sk rows">{Array.from({ length: n }, (_, i) => <i key={i} />)}</div>;

function Blocks({ shape }: { shape: Shape }) {
  if (shape === "split") {
    return (
      <>
        <div className="sk" style={{ height: 92 }} />
        <div className="skeleton-grid">
          <div className="sk" style={{ height: 380 }} />
          <div className="sk" style={{ height: 380 }} />
        </div>
      </>
    );
  }
  if (shape === "cards") {
    return (
      <div className="skeleton-grid">
        <div className="sk" style={{ height: 300 }} />
        <div className="sk" style={{ height: 300 }} />
        <div className="sk" style={{ height: 240 }} />
        <div className="sk" style={{ height: 240 }} />
      </div>
    );
  }
  return (
    <>
      {shape === "figures" && <div className="sk" style={{ height: 320 }} />}
      <Rows n={8} />
    </>
  );
}

export function PageGate({ title, steps, children, shape = "rows", maxWaitMs = 20_000 }: Props) {
  const done = steps.filter((s) => s.done).length;
  const allDone = steps.every((s) => s.blocking === false || s.done);
  const [revealed, setRevealed] = useState(allDone);
  const [timedOut, setTimedOut] = useState(false);
  // A page that was ready at once just shows; one that had to load brings its rows in.
  const [waited] = useState(!allDone);
  if (allDone && !revealed) setRevealed(true);

  useEffect(() => {
    if (revealed) return;
    const t = setTimeout(() => setTimedOut(true), maxWaitMs);
    return () => clearTimeout(t);
  }, [maxWaitMs, revealed]);

  const show = revealed || timedOut;
  const pct = steps.length ? Math.round((done / steps.length) * 100) : 100;
  const waitingFor = steps.find((s) => !s.done && s.blocking !== false)?.label.toLowerCase();

  return (
    <>
      {!show && (
        <div className="skeleton" role="progressbar" aria-label={`Loading ${title}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
          <div className="sk bar" style={{ width: "min(280px, 60%)" }} />
          {waitingFor && <p className="cap waiting">Still loading {waitingFor}</p>}
          <Blocks shape={shape} />
        </div>
      )}
      <div style={show ? undefined : HIDDEN} aria-hidden={!show} data-arrived={show && waited ? "" : undefined}>
        {children}
      </div>
    </>
  );
}
