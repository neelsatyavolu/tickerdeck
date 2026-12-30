"use client";

import { useState } from "react";
import { addTradingDays, nearestIndex, niceTicks, scale, tickLabel } from "@/lib/chart";
import { points as fmtPoints, shortDate, usd } from "@/lib/format";
import type { Forecast } from "@/lib/forecast/montecarlo";
import type { SeriesPoint } from "./LineChart";
import { clampTip } from "./clampTip";
import { useWidth } from "./useWidth";

type Props = { history: SeriesPoint[]; forecast: Forecast; height?: number; money?: boolean };

const PAD = { top: 12, right: 64, bottom: 26, left: 60 };

/** Recent history, then the forecast's 50% and 90% ranges and median fanning out. */
export function FanChart({ history, forecast, height = 260, money = true }: Props) {
  const fmt = (n: number) => (money ? usd(n) : fmtPoints(n));
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const [mountedAt] = useState(() => Date.now());

  const t0 = history.length ? history[history.length - 1].t : mountedAt;
  const bands = forecast.bands.map((b) => ({ ...b, t: addTradingDays(t0, b.day) }));
  const allV = [...history.map((p) => p.v), ...bands.flatMap((b) => [b.p5, b.p95])];
  const ticks = niceTicks(Math.min(...allV), Math.max(...allV), 4);
  const tStart = history.length ? history[0].t : t0;
  const tEnd = bands[bands.length - 1].t;
  const x = scale(tStart, tEnd, PAD.left, width - PAD.right);
  const y = scale(ticks[0], ticks[ticks.length - 1], height - PAD.bottom, PAD.top);

  const path = (pts: [number, number][]) => pts.map(([a, b], i) => `${i ? "L" : "M"}${a.toFixed(1)},${b.toFixed(1)}`).join("");
  const band = (lo: "p5" | "p25", hi: "p75" | "p95") =>
    path([...bands.map((b) => [x(b.t), y(b[hi])] as [number, number]), ...[...bands].reverse().map((b) => [x(b.t), y(b[lo])] as [number, number])]) + "Z";
  const hist = path(history.map((p) => [x(p.t), y(p.v)]));
  const median = path(bands.map((b) => [x(b.t), y(b.p50)]));
  const bx = bands.map((b) => x(b.t));
  const end = bands[bands.length - 1];
  const h = hover === null ? null : bands[hover];

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left;
    setHover(px < bx[0] ? null : nearestIndex(bx, px));
  };

  return (
    <div>
      <div className="chart" ref={ref}>
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={`Forecast range: median ${fmt(end.p50)}, 90% range ${fmt(end.p5)} to ${fmt(end.p95)} by ${shortDate(end.t)}`}
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
        >
          <g className="grid">
            {ticks.map((t) => (
              <line key={t} x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} />
            ))}
          </g>
          <g className="axis">
            {ticks.map((t) => (
              <text key={t} x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end">{tickLabel(t, money)}</text>
            ))}
            {history.length > 1 && <text x={PAD.left} y={height - 6}>{shortDate(tStart)}</text>}
            {/* The dates at both ends need the room more on a phone. */}
            {width > 420 && <text x={x(t0)} y={height - 6} textAnchor={history.length > 1 ? "middle" : "start"}>Today</text>}
            <text x={width - PAD.right} y={height - 6} textAnchor="end">{shortDate(tEnd)}</text>
          </g>
          <line x1={x(t0)} x2={x(t0)} y1={PAD.top} y2={height - PAD.bottom} className="rule" />
          <path d={band("p5", "p95")} fill="var(--range-90)" />
          <path d={band("p25", "p75")} fill="var(--range-50)" />
          {history.length > 1 && <path d={hist} fill="none" stroke="var(--mute)" strokeWidth={2} strokeLinejoin="round" />}
          <path d={median} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" />
          <g className="axis">
            <text x={width - PAD.right + 6} y={y(end.p95)} dy="0.32em">{tickLabel(end.p95, money)}</text>
            <text x={width - PAD.right + 6} y={y(end.p50)} dy="0.32em" className="on">{tickLabel(end.p50, money)}</text>
            <text x={width - PAD.right + 6} y={y(end.p5)} dy="0.32em">{tickLabel(end.p5, money)}</text>
          </g>
          {h && hover !== null && <line x1={bx[hover]} x2={bx[hover]} y1={PAD.top} y2={height - PAD.bottom} className="rule" />}
        </svg>
        {h && hover !== null && (
          <div className="tooltip" style={{ left: clampTip(bx[hover], width, 92), top: PAD.top }}>
            <div className="t-label">{shortDate(h.t)}, day {h.day}</div>
            {([["95th", h.p95], ["75th", h.p75], ["Median", h.p50], ["25th", h.p25], ["5th", h.p5]] as const).map(([k, v]) => (
              <div key={k} className="t-pair"><span className="t-label">{k}</span><span>{fmt(v)}</span></div>
            ))}
          </div>
        )}
      </div>
      <div className="legend" aria-hidden="true">
        <span><span className="sw line" style={{ background: "var(--mute)" }} />History</span>
        <span><span className="sw line" style={{ background: "var(--accent)" }} />Median</span>
        <span><span className="sw" style={{ background: "var(--range-50)" }} />50% of outcomes</span>
        <span><span className="sw" style={{ background: "var(--range-90)" }} />90% of outcomes</span>
      </div>
    </div>
  );
}
