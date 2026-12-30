"use client";

import { niceTicks, scale, tickLabel } from "@/lib/chart";
import { measure } from "@/lib/measure";
import { pct, points as fmtPoints, shortDate, shortTime, usd } from "@/lib/format";
import { span } from "@/lib/market/intraday";
import { useMorph } from "../motion";
import { clampTip } from "./clampTip";
import { useDragMeasure } from "./useDragMeasure";
import { useWidth } from "./useWidth";

export type SeriesPoint = { t: number; v: number; volume?: number };

type Overlay = { label: string; points: { t: number; v: number }[] };

type Props = {
  points: SeriesPoint[];
  height?: number;
  label: string;
  /** Second series drawn as a step line (e.g. the analyst mean target over time). */
  overlay?: Overlay;
  /** Draw a volume strip under the price when points carry volume. */
  showVolume?: boolean;
  /** Dollars (default) or plain points, for indexes. */
  money?: boolean;
  /** Minute bars: space points evenly so nights and weekends take no room, and label them with the time. */
  intraday?: boolean;
};

const PAD = { top: 12, right: 6, bottom: 26, left: 60 };
const TIP_H = 84;
const VOLUME_H = 44;

const compact = (n: number) => new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);

/** Price/value line with crosshair and tooltip; optional overlay and volume. */
export function LineChart({ points, height = 260, label, overlay, showVolume, money = true, intraday = false }: Props) {
  const when = intraday ? shortTime : shortDate;
  const fmt = (n: number) => (money ? usd(n) : fmtPoints(n));
  const [ref, width] = useWidth<HTMLDivElement>();
  const enough = points.length >= 2;
  const t0 = enough ? points[0].t : 0;
  const t1 = enough ? points[points.length - 1].t : 1;
  const x = scale(t0, t1, PAD.left, width - PAD.right);
  const byIndex = scale(0, Math.max(1, points.length - 1), PAD.left, width - PAD.right);
  const xs = points.map((p, i) => (intraday ? byIndex(i) : x(p.t)));
  const { hover, anchor, measuring, handlers } = useDragMeasure(xs);

  const over = overlay?.points.filter((p) => p.t >= t0 - 40 * 86_400_000 && p.t <= t1) ?? [];
  const hasVolume = Boolean(showVolume && points.some((p) => p.volume));
  const plotBottom = height - PAD.bottom - (hasVolume ? VOLUME_H + 8 : 0);

  const vs = [...points.map((p) => p.v), ...over.map((p) => p.v)];
  const ticks = niceTicks(Math.min(...vs), Math.max(...vs), height < 220 ? 3 : 4);
  const y = scale(ticks[0], ticks[ticks.length - 1], plotBottom, PAD.top);
  const ys = useMorph(points.map((p) => y(p.v)), `${label}|${points.length}|${t0}`);
  if (!enough) return <p className="cap">Not enough history to chart.</p>;
  const line = ys.map((v, i) => `${i ? "L" : "M"}${xs[i].toFixed(1)},${v.toFixed(1)}`).join("");

  // Step line: each target holds until the next one, clipped to the chart.
  let overlayPath = "";
  if (over.length) {
    const steps = over.map((p, i) => {
      const xa = Math.max(PAD.left, x(p.t));
      const xb = i + 1 < over.length ? x(over[i + 1].t) : width - PAD.right;
      return `${i ? "L" : "M"}${xa.toFixed(1)},${y(p.v).toFixed(1)}H${Math.min(xb, width - PAD.right).toFixed(1)}`;
    });
    overlayPath = steps.join("");
  }

  // The opening and closing auctions dwarf every other minute, so minute bars scale to the 98th percentile.
  const volumes = hasVolume ? points.map((p) => p.volume ?? 0).sort((a, b) => a - b) : [];
  const maxVol = hasVolume ? (intraday && volumes[Math.floor(volumes.length * 0.98)]) || volumes[volumes.length - 1] : 0;
  const volH = (v: number) => Math.min(1, v / maxVol) * VOLUME_H;
  const barW = Math.max(1, (width - PAD.left - PAD.right) / points.length - 1);
  const first = points[0];
  const last = points[points.length - 1];
  const h = hover === null ? null : points[hover];
  const hTarget = h ? [...over].reverse().find((p) => p.t <= h.t) : undefined;

  const m = measuring && anchor !== null && hover !== null ? measure(points, anchor, hover) : null;
  const mColor = m && m.change < 0 ? "var(--danger)" : "var(--ok)";

  return (
    <div>
      <div className="chart" ref={ref}>
        <svg width={width} height={height} role="img" aria-label={`${label}: ${fmt(first.v)} on ${when(first.t)} to ${fmt(last.v)} on ${when(last.t)}`} {...handlers}>
          <g className="grid">
            {ticks.map((t) => (
              <line key={t} x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} />
            ))}
          </g>
          <g className="axis">
            {ticks.map((t) => (
              <text key={t} x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end">{tickLabel(t, money)}</text>
            ))}
            <text x={PAD.left} y={height - 6}>{when(first.t)}</text>
            <text x={width - PAD.right} y={height - 6} textAnchor="end">{when(last.t)}</text>
            {hasVolume && <text x={PAD.left - 8} y={plotBottom + 8 + VOLUME_H / 2} dy="0.32em" textAnchor="end">Volume</text>}
          </g>
          {hasVolume && (
            <g aria-hidden="true">
              {points.map((p, i) =>
                p.volume ? (
                  <rect key={p.t} x={xs[i] - barW / 2} width={barW} y={height - PAD.bottom - volH(p.volume)} height={volH(p.volume)} fill={hover === i ? "var(--mute)" : "var(--line-strong)"} />
                ) : null,
              )}
            </g>
          )}
          {overlayPath && <path d={overlayPath} fill="none" stroke="var(--mute)" strokeWidth={1.75} strokeDasharray="5 4" strokeLinejoin="round" />}
          <path d={line} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {hover === null && <circle className="ring" cx={xs[xs.length - 1]} cy={ys[ys.length - 1]} r={5} fill="var(--accent)" />}
          {m && (
            <g aria-hidden="true">
              <rect x={xs[m.lo]} y={PAD.top} width={Math.max(1, xs[m.hi] - xs[m.lo])} height={plotBottom - PAD.top} fill={mColor} opacity={0.12} />
              {[m.lo, m.hi].map((i) => (
                <g key={i}>
                  <line x1={xs[i]} x2={xs[i]} y1={PAD.top} y2={plotBottom} stroke={mColor} strokeWidth={1} />
                  <circle cx={xs[i]} cy={y(points[i].v)} r={4} fill={mColor} className="ring" />
                </g>
              ))}
            </g>
          )}
          {!m && h && hover !== null && (
            <g>
              <line className="rule" x1={xs[hover]} x2={xs[hover]} y1={PAD.top} y2={height - PAD.bottom} />
              <circle className="pt ring" r={5} fill="var(--accent)" style={{ transform: `translate(${xs[hover]}px, ${y(h.v)}px)` }} />
            </g>
          )}
        </svg>
        {m && (
          <div className="tooltip measure-tip" style={{ left: clampTip((xs[m.lo] + xs[m.hi]) / 2, width, 110), top: PAD.top }} role="status">
            <div className="t-label">{when(m.from.t)} → {when(m.to.t)}, {intraday ? span(m.to.t - m.from.t) : `${m.days} day${m.days === 1 ? "" : "s"}`}</div>
            <div className="name" style={{ color: mColor }}>
              {m.change >= 0 ? "+" : "−"}{fmt(Math.abs(m.change))} ({pct(m.pct)})
            </div>
            <div className="t-label">{fmt(m.from.v)} → {fmt(m.to.v)}</div>
          </div>
        )}
        {!m && h && hover !== null && (
          <div className="tooltip" style={{ left: clampTip(xs[hover], width, 84), top: y(h.v) > TIP_H + 16 ? y(h.v) - TIP_H - 12 : y(h.v) + 16 }}>
            <div className="t-label">{when(h.t)}</div>
            <div className="name">{fmt(h.v)}</div>
            {h.volume ? <div className="t-label">Volume {compact(h.volume)}</div> : null}
            {hTarget && <div className="t-label">{overlay?.label} {fmt(hTarget.v)}</div>}
            {anchor === null && !h.volume && !hTarget && <div className="t-label">Drag to measure</div>}
          </div>
        )}
      </div>
      {over.length > 0 && (
        <div className="legend" aria-hidden="true">
          <span><span className="sw line" style={{ background: "var(--accent)" }} />{label}</span>
          <span><span className="sw dash" />{overlay?.label}</span>
        </div>
      )}
    </div>
  );
}
