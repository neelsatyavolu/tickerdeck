"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAssistant } from "@/components/Assistant";
import { LineChart } from "@/components/charts/LineChart";
import { ForecastPanel } from "@/components/ForecastPanel";
import { HoldingForm } from "@/components/HoldingForm";
import { HoldingsTable } from "@/components/HoldingsTable";
import { ImportCsv } from "@/components/ImportCsv";
import { useLivePrices } from "@/components/LivePrices";
import { PageGate } from "@/components/PageGate";
import { KIND_LABEL, PortfolioForm } from "@/components/PortfolioForm";
import { usePortfolios } from "@/components/Portfolios";
import { useHistories } from "@/components/useHistory";
import { Reveal, Roll } from "@/components/motion";
import { ConfirmButton, ErrorText, Seg, Stat } from "@/components/ui";
import { pct, signedUsd, timeAgo, tone, usd } from "@/lib/format";
import type { HistoryRange } from "@/lib/market/types";
import { holdingsValueSeries } from "@/lib/portfolio/history";
import { aggregatePositions, portfolioTotals } from "@/lib/portfolio/math";
import { syncBrokerage } from "@/lib/client/plaid";
import { addHolding, deletePortfolio, updatePortfolio } from "@/lib/client/portfolios";
import { isStale } from "@/lib/plaid/stale";
import { syncSummary } from "@/lib/plaid/summary";

/** What the range is called on screen. */
const RANGE_LABEL = { "3mo": "3M", "6mo": "6M", "1y": "1Y", "2y": "2Y", "5y": "5Y", "10y": "10Y" };
const RANGES = ["3mo", "6mo", "1y", "2y", "5y", "10y"] as const satisfies readonly HistoryRange[];

export default function PortfolioPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { portfolios, loading, mutate, refresh } = usePortfolios();
  const { ask } = useAssistant();
  const portfolio = portfolios.find((p) => p.id === id);
  const symbols = useMemo(() => [...new Set(portfolio?.holdings.map((h) => h.symbol) ?? [])], [portfolio]);
  const { prices, checked } = useLivePrices(symbols);
  const [forecastFor, setForecastFor] = useState<string | null>(null);
  const onForecastSettled = useCallback(() => setForecastFor(id), [id]);
  const [range, setRange] = useState<(typeof RANGES)[number]>("1y");
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [synced, setSynced] = useState<string | null>(null);

  // A portfolio synced from a brokerage: read-only here, refreshed from there.
  const link = portfolio?.link ?? null;
  const sync = useCallback(
    async (itemId: string) => {
      setSyncing(true);
      setError(null);
      try {
        setSynced(syncSummary(await mutate(() => syncBrokerage(itemId))));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Sync failed.");
        await refresh(); // the link's status may have changed
      } finally {
        setSyncing(false);
      }
    },
    [mutate, refresh],
  );

  // Catch up once per visit when the last sync is old. Not while the
  // brokerage wants a new sign-in: that sync would only fail again.
  const autoSynced = useRef<string | null>(null);
  useEffect(() => {
    if (!link || link.status !== "ok" || !isStale(link.last_synced_at) || autoSynced.current === link.item_id) return;
    autoSynced.current = link.item_id;
    sync(link.item_id);
  }, [link, sync]);

  const positions = useMemo(() => (portfolio ? aggregatePositions(portfolio.holdings, prices) : []), [portfolio, prices]);
  const totals = portfolio ? portfolioTotals(portfolio, positions) : null;
  const sharesBySymbol = useMemo(() => Object.fromEntries(positions.map((p) => [p.symbol, p.shares])), [positions]);
  const held = positions.filter((p) => p.shares > 0).map((p) => p.symbol);
  const { data: histories, failed, loading: historyLoading } = useHistories(held, range);
  const { data: yearHistories } = useHistories(held, "1y");
  const valueSeries = useMemo(() => holdingsValueSeries(histories, sharesBySymbol), [histories, sharesBySymbol]);
  const yearSeries = useMemo(() => holdingsValueSeries(yearHistories, sharesBySymbol), [yearHistories, sharesBySymbol]);
  const exposures = positions.filter((p) => p.shares > 0 && p.marketValue).map((p) => ({ symbol: p.symbol, value: p.marketValue ?? 0 }));
  const runKey = positions.map((p) => `${p.symbol}:${p.shares}:${p.price !== null}`).join("|");

  const noCharts = !portfolio || portfolio.kind === "watchlist" || held.length === 0;
  const steps = [
    { label: "Portfolio", done: !loading },
    { label: "Live prices", done: !loading && symbols.every((s) => prices[s] || checked[s]) },
    { label: "Price history", done: !loading && (noCharts || !historyLoading), blocking: false },
    { label: "Forecast", done: !loading && (noCharts || forecastFor === id || (symbols.every((s) => prices[s] || checked[s]) && exposures.length === 0)), blocking: false },
  ];

  if (loading) return <PageGate key={`loading-${id}`} title="portfolio" steps={steps} shape="figures">{null}</PageGate>;
  if (!portfolio || !totals) {
    return (
      <div className="empty">
        <h1 className="title" style={{ marginBottom: 12 }}>Portfolio not found</h1>
        <p>This portfolio doesn&apos;t exist or was deleted.</p>
        <Link className="btn btn-primary" href="/portfolios">Back to portfolios</Link>
      </div>
    );
  }

  const isWatch = portfolio.kind === "watchlist";
  const isPaper = portfolio.kind === "paper";

  const remove = async () => {
    try {
      await mutate(() => deletePortfolio(portfolio.id));
      router.push("/portfolios");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete.");
    }
  };

  const status = [
    link ? link.institution : KIND_LABEL[portfolio.kind],
    isPaper && portfolio.start_date ? `since ${portfolio.start_date}` : "",
    link ? (syncing ? "syncing" : link.last_synced_at ? `synced ${timeAgo(Date.parse(link.last_synced_at))}` : "not synced yet") : "",
  ].filter(Boolean).join(", ");

  return (
    <PageGate key={id} title={portfolio.name} steps={steps} shape="figures">
      <div className="page-head">
        <div>
          <h1 className="title">{portfolio.name}</h1>
          <p className="cap">{status}</p>
        </div>
        <div className="row">
          {link ? (
            link.status === "ok" && <button className="btn btn-quiet" onClick={() => sync(link.item_id)} disabled={syncing}>{syncing ? "Syncing" : "Sync now"}</button>
          ) : (
            <>
              <ConfirmButton title={`Delete ${portfolio.name}?`} body="The portfolio and all its holdings will be deleted. This can't be undone." action="Delete portfolio" onConfirm={remove}>Delete</ConfirmButton>
              <button className="btn btn-quiet" onClick={() => setEditing((v) => !v)} aria-expanded={editing}>Edit</button>
            </>
          )}
          <button className="btn btn-secondary" onClick={() => ask(`Review the "${portfolio.name}" portfolio: performance, concentration and the main risks.`, { portfolioId: portfolio.id })}>Ask about this</button>
        </div>
      </div>
      {link?.status === "login_required" && (
        <p className="mt-16">{link.institution} needs you to sign in again before this can sync. <Link className="link" href="/settings">Reconnect in Settings</Link></p>
      )}
      {synced && <p className="cap mt-16" role="status">{synced}</p>}
      <ErrorText error={error} />
      <Reveal open={editing}>
        <div className="mt-24">
          <PortfolioForm
            initial={portfolio}
            submitLabel="Save"
            onCancel={() => setEditing(false)}
            onSubmit={async (values) => {
              await mutate(() => updatePortfolio(portfolio.id, values));
              setEditing(false);
            }}
          />
        </div>
      </Reveal>

      {!isWatch && (
        <div className="figures mt-32">
          <Stat lead label="Value" value={<Roll text={usd(totals.marketValue + totals.cash)} />} sub={isPaper ? `${usd(totals.cash)} in cash` : undefined} />
          <Stat label="Today" value={signedUsd(totals.dayChange)} valueTone={tone(totals.dayChange)} sub={pct(totals.dayChangePct)} />
          <Stat label="Total gain" value={signedUsd(totals.totalGain)} valueTone={tone(totals.totalGain)} sub={pct(totals.totalGainPct)} />
          <Stat label={isPaper ? "Starting cash" : "Cost"} value={usd(isPaper ? portfolio.starting_cash : totals.cost)} sub={isPaper ? "Paper money" : "What you paid"} />
        </div>
      )}
      {totals.missing.length > 0 && <p className="cap mt-16">Waiting for prices: {totals.missing.join(", ")}</p>}

      {!isWatch && held.length > 0 && (
        <section className="section" style={{ marginTop: 32 }}>
          <div className="section-head">
            <div>
              <h2 className="sect">Value of current holdings</h2>
              <p className="cap">What today&apos;s shares would have been worth each day, whenever you bought them.{failed.length > 0 && ` No history for ${failed.join(", ")}.`}</p>
            </div>
            <Seg label="History range" value={range} options={RANGES} onChange={setRange} format={(r) => RANGE_LABEL[r]} />
          </div>
          {historyLoading && valueSeries.length === 0 ? (
            <div className="block-loading" style={{ height: 280 }} role="status" aria-label="Loading history" />
          ) : (
            <LineChart points={valueSeries} label="Value of current holdings" height={280} />
          )}
        </section>
      )}

      <section className="section">
        <div className="section-head">
          <h2 className="sect">Holdings</h2>
          {!link && !adding && !importing && (
            <div className="row">
              <button className="btn btn-secondary" onClick={() => setImporting(true)}>Import CSV</button>
              <button className="btn btn-primary" onClick={() => setAdding(true)}>Add {isWatch ? "symbol" : "holding"}</button>
            </div>
          )}
        </div>
        <Reveal open={importing}>
          <div style={{ marginBottom: 16 }}>
            <ImportCsv portfolioId={portfolio.id} onCancel={() => setImporting(false)} onDone={() => setImporting(false)} />
          </div>
        </Reveal>
        <Reveal open={adding}>
          <div className="card" style={{ marginBottom: 16 }}>
            <HoldingForm
              kind={portfolio.kind}
              submitLabel="Add"
              onCancel={() => setAdding(false)}
              onSubmit={async (values) => {
                await mutate(() => addHolding(portfolio.id, values));
              }}
            />
          </div>
        </Reveal>
        {positions.length === 0 ? (
          !adding && !importing && <div className="empty" style={{ paddingTop: 0 }}><p>{link ? `No positions tickerquill can track in this ${link.institution} account.` : "No holdings yet. Add a symbol to start tracking it live."}</p></div>
        ) : (
          <HoldingsTable portfolio={portfolio} positions={positions} />
        )}
      </section>

      {!isWatch && held.length > 0 && (
        <section className="section">
          <div className="section-head"><h2 className="sect">Forecast</h2></div>
          <ForecastPanel
            exposures={exposures}
            runKey={runKey}
            history={yearSeries}
            onSettled={onForecastSettled}
            onAskOutlook={() => ask(`Give a bull, base and bear outlook for the "${portfolio.name}" portfolio over the next 3 months, using the forecast range, analyst targets and recent news for its biggest positions.`, { portfolioId: portfolio.id })}
          />
        </section>
      )}
    </PageGate>
  );
}
