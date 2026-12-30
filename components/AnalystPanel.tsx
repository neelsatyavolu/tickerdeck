"use client";

import { usd } from "@/lib/format";
import type { AnalystTargets, Recommendation } from "@/lib/market/types";

/** Low–high analyst target range with the mean and the current price marked on it. */
export function TargetRange({ targets, price }: { targets: AnalystTargets; price: number | null }) {
  const { low, high, mean } = targets;
  if (low === null || high === null) return <p className="cap">No price target range.</p>;
  const lo = Math.min(low, price ?? low);
  const hi = Math.max(high, price ?? high);
  const at = (v: number) => `${((v - lo) / (hi - lo || 1)) * 100}%`;
  const upside = price && mean ? mean / price - 1 : null;
  return (
    <div>
      <div className="targets" role="img" aria-label={`Analyst targets from ${usd(low)} to ${usd(high)}, mean ${usd(mean)}, current price ${usd(price)}`}>
        <div className="span" style={{ left: at(low), width: `calc(${at(high)} - ${at(low)})` }} />
        {mean !== null && <div className="mean" style={{ left: at(mean) }} />}
        {price !== null && <div className="now" style={{ left: at(price) }} />}
      </div>
      <div className="spread cap num" style={{ marginTop: 4 }}>
        <span>Low {usd(low, { digits: 0 })}</span>
        <span>High {usd(high, { digits: 0 })}</span>
      </div>
      <div className="legend">
        <span><span className="sw" style={{ background: "var(--ink)" }} />Price now</span>
        <span className="num"><span className="sw" style={{ background: "var(--accent)" }} />Mean target {usd(mean, { digits: 0 })}{upside !== null && `, ${upside >= 0 ? "+" : "−"}${Math.abs(upside * 100).toFixed(1)}%`}</span>
      </div>
      {targets.analysts !== null && <p className="cap mt-8">{targets.analysts} analysts{targets.rating ? `, consensus ${targets.rating.toLowerCase()}` : ""}</p>}
    </div>
  );
}

const RATING_ROWS: { key: keyof Omit<Recommendation, "period">; label: string }[] = [
  { key: "strongBuy", label: "Strong buy" },
  { key: "buy", label: "Buy" },
  { key: "hold", label: "Hold" },
  { key: "sell", label: "Sell" },
  { key: "strongSell", label: "Strong sell" },
];

/** Latest month's rating counts as single-hue bars with the count beside them. */
export function Ratings({ rec }: { rec: Recommendation }) {
  const max = Math.max(...RATING_ROWS.map((r) => rec[r.key]), 1);
  return (
    <div>
      {RATING_ROWS.map((r) => (
        <div key={r.key} className="mover-row" style={{ gridTemplateColumns: "84px minmax(0, 1fr) 28px" }}>
          <span className="cap">{r.label}</span>
          <span className="bar" style={{ width: `${(rec[r.key] / max) * 100}%` }} aria-hidden="true" />
          <span className="num">{rec[r.key]}</span>
        </div>
      ))}
      <p className="cap mt-8">Ratings as of {rec.period}</p>
    </div>
  );
}
