"use client";

import { useEffect, useRef, useState } from "react";
import { postJson } from "@/lib/client/api";
import { HORIZONS, type Forecast, type Horizon } from "@/lib/forecast/montecarlo";
import { plainPct, points, usd } from "@/lib/format";
import { FanChart } from "./charts/FanChart";
import type { SeriesPoint } from "./charts/LineChart";
import { ErrorText, Seg, Stat } from "./ui";

type Exposure = { symbol: string; value: number };

type Props = {
  /** Current exposures. Read when a forecast runs, so live ticks don't trigger reruns. */
  exposures: Exposure[];
  /** Changes only when what's held changes (symbols/shares), which triggers a rerun. */
  runKey: string;
  history: SeriesPoint[];
  onAskOutlook?: () => void;
  /** Called once a forecast has resolved (with a result or an error), for page loaders. */
  onSettled?: () => void;
  initialHorizon?: Horizon;
  /** Dollars (default) or plain points, for indexes. */
  money?: boolean;
};

const HORIZON_LABEL: Record<Horizon, string> = { "1w": "1 week", "1m": "1 month", "3m": "3 months", "6m": "6 months", "1y": "1 year" };
const HORIZON_KEYS = Object.keys(HORIZONS) as Horizon[];

export function ForecastPanel({ exposures, runKey, history, onAskOutlook, onSettled, initialHorizon = "3m", money = true }: Props) {
  const fmt = (n: number, digits?: number) => (money ? usd(n, digits === undefined ? {} : { digits }) : points(n, digits ?? 2));
  const [horizon, setHorizon] = useState<Horizon>(initialHorizon);
  const [result, setResult] = useState<{ id: string; forecast: Forecast | null; error: string | null } | null>(null);
  const latest = useRef(exposures);
  const ready = exposures.some((e) => e.value > 0);
  const id = `${horizon}|${runKey}`;

  useEffect(() => {
    latest.current = exposures;
  });

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const runId = `${horizon}|${runKey}`;
    postJson<Forecast>("/api/forecast", { horizon, exposures: latest.current.filter((e) => e.value > 0) })
      .then((f) => !cancelled && setResult({ id: runId, forecast: f, error: null }))
      .catch((err) => !cancelled && setResult({ id: runId, forecast: null, error: err instanceof Error ? err.message : "Forecast failed." }));
    return () => {
      cancelled = true;
    };
  }, [horizon, runKey, ready]);

  // Keep the previous chart visible while a new horizon runs.
  const loading = result?.id !== id;
  const settled = ready && !loading;
  useEffect(() => {
    if (settled) onSettled?.();
  }, [settled, onSettled]);
  const forecast = result?.forecast ?? null;
  const error = !loading ? result?.error ?? null : null;

  // Show the tail of history at roughly the same span as the forecast.
  const tail = history.slice(-Math.max(HORIZONS[horizon] * 2, 40));

  return (
    <div className="stack">
      <div className="spread">
        <Seg label="Forecast horizon" value={horizon} options={HORIZON_KEYS} onChange={setHorizon} format={(h) => h.toUpperCase()} />
        {onAskOutlook && <button className="btn btn-secondary" onClick={onAskOutlook}>AI outlook</button>}
      </div>
      {!ready ? (
        <p className="cap">Forecasts appear once there are priced holdings with shares.</p>
      ) : error ? (
        <ErrorText error={error} />
      ) : !forecast ? (
        <div className="block-loading" style={{ height: 372 }} role="status" aria-label="Simulating" />
      ) : (
        <div aria-busy={loading}>
          <FanChart history={tail} forecast={forecast} money={money} />
          <div className="forecast-foot">
          <div className="figures">
            <Stat label={`Median in ${HORIZON_LABEL[horizon]}`} value={fmt(forecast.end.p50)} sub={plainPct(forecast.end.p50 / forecast.start - 1)} />
            <Stat label="90% range" value={`${fmt(forecast.end.p5, 0)} – ${fmt(forecast.end.p95, 0)}`} sub="5th to 95th percentile" />
            <Stat label="Chance of gain" value={plainPct(forecast.probGain, 0)} sub={`After ${HORIZON_LABEL[horizon]}`} />
            <Stat label="Volatility" value={plainPct(forecast.annualVol, 0)} sub="Per year" />
          </div>
          <p className="cap">
            {forecast.paths.toLocaleString()} simulated paths resampling {forecast.sampleDays} trading days of returns, with the median assumed to grow {plainPct(forecast.annualDrift, 0)} a year. This shows a range based on past volatility. It is not a prediction.
          </p>
          </div>
        </div>
      )}
    </div>
  );
}
