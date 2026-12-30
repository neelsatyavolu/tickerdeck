"use client";

import Link from "next/link";
import { niceTicks, scale } from "@/lib/chart";
import { pct, plainPct, tone, usd } from "@/lib/format";
import { prefetchStock } from "@/lib/client/prefetch";
import { YAHOO_PAGES, yahooUrl } from "@/lib/links";
import type { PeriodReturn } from "@/lib/market/performance";
import { paysDividend } from "@/lib/market/stats";
import type { EarningsPoint, KeyStats } from "@/lib/market/types";
import { useWidth } from "./charts/useWidth";
import { Icon } from "./Icon";

const num = (v: number | null, digits = 2) => (v === null ? "—" : v.toLocaleString("en-US", { maximumFractionDigits: digits }));
const big = (v: number | null) => (v === null ? "—" : `$${new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(v)}`);
const count = (v: number | null) => (v === null ? "—" : new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(v));

/** Return over each standard window, signed and coloured. */
export function PerformanceStrip({ rows }: { rows: PeriodReturn[] }) {
  if (rows.length === 0) return null;
  return (
    <div className="strip perf-strip" role="list" aria-label="Price performance">
      {rows.map((r) => (
        <div key={r.label} role="listitem">
          <div className="cap">{r.label}</div>
          <span className={`value ${tone(r.value)}`}>{pct(r.value, 1)}</span>
        </div>
      ))}
    </div>
  );
}

/** A label and its figure per line, in as many columns as fit. */
function Ledger({ rows }: { rows: [string, React.ReactNode][] }) {
  const lines = (columns: number) => Math.ceil(rows.length / columns);
  return (
    <div className="ledger-wrap">
      <dl className="ledger" style={{ "--rows-1": rows.length, "--rows-2": lines(2), "--rows-3": lines(3) } as React.CSSProperties}>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

const signedPct = (v: number | null) => (v === null ? "—" : <span className={tone(v)}>{pct(v, 1)}</span>);

/** The figures there are; what a company or fund doesn't report is left out. */
export function KeyStatsGrid({ stats, price }: { stats: KeyStats; price: number | null }) {
  const { low52: low, high52: high } = stats;
  const at = low !== null && high !== null && high > low && price !== null ? Math.min(1, Math.max(0, (price - low) / (high - low))) : null;
  const rows: [string, React.ReactNode][] = [
    ["52-week low", usd(low)],
    ["52-week high", usd(high)],
    ["In that range", at === null ? "—" : (
      <span className="range" role="img" aria-label={`${Math.round(at * 100)}% of the way from the 52-week low to the high`}>
        <span className="range-track"><i style={{ left: `${at * 100}%` }} /></span>
      </span>
    )],
    ["Volume today", count(stats.volume)],
    ["Average volume", count(stats.avgVolume ?? stats.avgVolume10d)],
    ["Day range", stats.dayLow !== null && stats.dayHigh !== null ? `${usd(stats.dayLow)} – ${usd(stats.dayHigh)}` : "—"],
    ["Market cap", big(stats.marketCap)],
    ["P/E (TTM)", num(stats.peTTM, 1)],
    ["EPS (TTM)", stats.epsTTM === null ? "—" : usd(stats.epsTTM)],
    ["PEG", num(stats.pegTTM, 2)],
    ["P/S (TTM)", num(stats.psTTM, 1)],
    ["P/B", num(stats.pb, 1)],
    ["Beta", num(stats.beta, 2)],
    ...(paysDividend(stats) === false
      ? ([["Dividend", "None"]] as [string, React.ReactNode][])
      : ([
          ["Dividend yield", plainPct(stats.dividendYield, 2)],
          ["Annual dividend", stats.annualDividend ? usd(stats.annualDividend, { digits: 2 }) : "—"],
          ["Ex-dividend", stats.exDividendDate ?? "—"],
        ] as [string, React.ReactNode][])),
    ["Debt / equity", num(stats.debtToEquity, 2)],
    ["Gross margin", plainPct(stats.grossMargin, 1)],
    ["Operating margin", plainPct(stats.operatingMargin, 1)],
    ["Net margin", plainPct(stats.netMargin, 1)],
    ["Return on equity", plainPct(stats.roe, 1)],
    ["Revenue growth (YoY)", signedPct(stats.revenueGrowthYoy)],
    ["EPS growth (YoY)", signedPct(stats.epsGrowthYoy)],
    ["YTD vs S&P 500", signedPct(stats.relativeToSP500Ytd)],
  ];
  return <Ledger rows={rows.filter(([, v]) => v !== "—")} />;
}

const E_PAD = { top: 16, right: 8, bottom: 48, left: 52 };

const quarter = (period: string) => new Date(`${period.slice(0, 7)}-15`).toLocaleDateString("en-US", { month: "short", year: "numeric" });

/** Reported EPS against the estimate for recent quarters, with the surprise underneath. */
export function EarningsChart({ rows }: { rows: EarningsPoint[] }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const usable = rows.filter((r) => r.actual !== null || r.estimate !== null);
  if (usable.length === 0) return <p className="cap">No earnings history.</p>;
  const height = 300;
  const vs = usable.flatMap((r) => [r.actual, r.estimate]).filter((v): v is number => v !== null);
  const ticks = niceTicks(Math.min(...vs), Math.max(...vs), 3);
  const band = (width - E_PAD.left - E_PAD.right) / usable.length;
  const cx = (i: number) => E_PAD.left + band * (i + 0.5);
  const y = scale(ticks[0], ticks[ticks.length - 1], height - E_PAD.bottom, E_PAD.top);
  return (
    <div>
      <div className="chart" ref={ref}>
        <svg width={width} height={height} role="img" aria-label={`Earnings per share, last ${usable.length} quarters, actual versus estimate`}>
          <g className="grid">{ticks.map((t) => <line key={t} x1={E_PAD.left} x2={width - E_PAD.right} y1={y(t)} y2={y(t)} />)}</g>
          <g className="axis">
            {ticks.map((t) => <text key={t} x={E_PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end">${t.toFixed(2)}</text>)}
            {usable.map((r, i) => (
              <text key={r.period} x={cx(i)} y={height - 26} textAnchor="middle">{quarter(r.period)}</text>
            ))}
          </g>
          {usable.map((r, i) => (
            <g key={r.period}>
              {r.estimate !== null && <circle cx={cx(i)} cy={y(r.estimate)} r={6} fill="none" stroke="var(--mute)" strokeWidth={2}><title>Estimate {usd(r.estimate)}</title></circle>}
              {r.actual !== null && <circle cx={cx(i)} cy={y(r.actual)} r={5} className="ring" fill="var(--accent)"><title>Actual {usd(r.actual)}</title></circle>}
              {r.surprisePercent !== null && (
                <text x={cx(i)} y={height - 6} textAnchor="middle" style={{ fontSize: 13, fontVariantNumeric: "tabular-nums", fill: r.surprisePercent >= 0 ? "var(--ok)" : "var(--danger)" }}>
                  {width < 420 ? "" : r.surprisePercent >= 0 ? "Beat " : "Missed "}{pct(r.surprisePercent / 100, 1)}
                </text>
              )}
            </g>
          ))}
        </svg>
      </div>
      <div className="legend" aria-hidden="true">
        <span><span className="sw" style={{ background: "var(--accent)" }} />Reported EPS</span>
        <span><span className="sw ring" />Estimate</span>
      </div>
    </div>
  );
}

export function YahooLinks({ symbol }: { symbol: string }) {
  return (
    <nav className="row" aria-label={`${symbol} on Yahoo Finance`}>
      {YAHOO_PAGES.map(([label, page]) => (
        <a key={label} className="chip" href={yahooUrl(symbol, page)} target="_blank" rel="noopener noreferrer">
          {label}<Icon name="out" />
        </a>
      ))}
    </nav>
  );
}

export function Peers({ symbols }: { symbols: string[] }) {
  if (symbols.length === 0) return <p className="cap">No peers listed.</p>;
  return (
    <div className="row">
      {symbols.map((s) => (
        <Link key={s} href={`/s/${encodeURIComponent(s)}`} className="chip" onMouseEnter={() => prefetchStock(s)}>{s}</Link>
      ))}
    </div>
  );
}
