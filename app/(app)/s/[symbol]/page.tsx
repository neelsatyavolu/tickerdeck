"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Ratings, TargetRange } from "@/components/AnalystPanel";
import { useAssistant } from "@/components/Assistant";
import { LineChart } from "@/components/charts/LineChart";
import { ForecastPanel } from "@/components/ForecastPanel";
import { HoldingForm } from "@/components/HoldingForm";
import { useLivePrices } from "@/components/LivePrices";
import { PageGate } from "@/components/PageGate";
import { usePortfolios } from "@/components/Portfolios";
import { WatchButton } from "@/components/Watchlist";
import { AddToDashboard } from "@/components/dashboard/AddToDashboard";
import { EarningsChart, KeyStatsGrid, Peers, PerformanceStrip, YahooLinks } from "@/components/StockPanels";
import { useExtended } from "@/components/useExtended";
import { useHistories, useIntraday } from "@/components/useHistory";
import { Icon } from "@/components/Icon";
import { Reveal, Roll, Steady } from "@/components/motion";
import { Change, Seg, Select } from "@/components/ui";
import { cachedApi } from "@/lib/client/api";
import { addHolding } from "@/lib/client/portfolios";
import { priceOf, timeAgo, usd } from "@/lib/format";
import { yahooUrl } from "@/lib/links";
import { lastDays, periodReturns } from "@/lib/market/performance";
import type { AnalystTargets, EarningsPoint, KeyStats, NewsItem, Profile, QuoteSnapshot, Recommendation, TargetPoint } from "@/lib/market/types";

type Panel<T> = { value: T | null; error: string | null };
type StockInfo = {
  symbol: string;
  quote: Panel<QuoteSnapshot>;
  profile: Panel<Profile>;
  stats: Panel<KeyStats>;
  targets: Panel<{ targets: AnalystTargets; history: TargetPoint[] }>;
  recommendations: Panel<Recommendation[]>;
  news: Panel<NewsItem[]>;
  earnings: Panel<EarningsPoint[]>;
  peers: Panel<string[]>;
};

const RANGES = { "1M": 31, "3M": 92, "6M": 183, "1Y": 366, "2Y": 731, "5Y": 1827, "10Y": 3653 } as const;
// Short ranges are drawn from minute bars: 1D and 3D by the minute, 1W and 2W in five-minute bars.
const INTRADAY = { "1D": "1d", "3D": "3d", "1W": "1w", "2W": "2w" } as const;
type Range = keyof typeof INTRADAY | keyof typeof RANGES;
const RANGE_KEYS = [...Object.keys(INTRADAY), ...Object.keys(RANGES)] as Range[];
const isIntraday = (r: Range): r is keyof typeof INTRADAY => r in INTRADAY;

export default function StockPage() {
  const params = useParams<{ symbol: string }>();
  const symbol = decodeURIComponent(params.symbol).toUpperCase();
  const [loaded, setLoaded] = useState<{ symbol: string; info: StockInfo | null; error: string | null } | null>(null);
  const info = loaded?.symbol === symbol ? loaded.info : null;
  const error = loaded?.symbol === symbol ? loaded.error : null;
  const [range, setRange] = useState<Range>("1Y");
  const { prices, checked, lastTrade } = useLivePrices([symbol]);
  const [forecastFor, setForecastFor] = useState<string | null>(null);
  const onForecastSettled = useCallback(() => setForecastFor(symbol), [symbol]);
  // One 10-year fetch feeds every range, the performance strip and the forecast.
  const { data: hist, failed, loading: histLoading } = useHistories([symbol], "10y");
  const { ask } = useAssistant();

  useEffect(() => {
    let cancelled = false;
    cachedApi<StockInfo>(`/api/market/stock/${encodeURIComponent(symbol)}`, 2 * 60_000)
      .then((d) => !cancelled && setLoaded({ symbol, info: d, error: null }))
      .catch((err) => !cancelled && setLoaded({ symbol, info: null, error: err instanceof Error ? err.message : "Could not load." }));
    return () => {
      cancelled = true;
    };
  }, [symbol]);

  const live = prices[symbol];
  const ext = useExtended([symbol], prices)[symbol];
  const price = live?.price ?? info?.quote.value?.price ?? null;
  const prevClose = live?.prevClose ?? info?.quote.value?.prevClose ?? null;
  const change = price !== null && prevClose ? price - prevClose : null;
  const all = useMemo(() => hist[symbol] ?? [], [hist, symbol]);
  const intraday = isIntraday(range);
  const bars = useIntraday(symbol, intraday ? INTRADAY[range] : null);
  const points = useMemo(() => {
    if (!isIntraday(range)) return lastDays(all, RANGES[range]).map((p) => ({ t: p.t, v: p.close, volume: p.volume }));
    const series = bars.points.map((p) => ({ t: p.t, v: p.close, volume: p.volume }));
    const lastBar = series[series.length - 1];
    // The live trade extends the last bar, so the line moves between refreshes.
    return live?.fromTrade && lastBar && live.time > lastBar.t ? [...series, { t: live.time, v: live.price }] : series;
  }, [all, range, bars.points, live]);
  // While minute bars load, the range that was showing stays (dimmed), so the chart never blinks out.
  const [shown, setShown] = useState<{ symbol: string; range: Range; points: typeof points } | null>(null);
  const pickRange = (next: Range) => {
    if (points.length > 0) setShown({ symbol, range, points });
    setRange(next);
  };
  const kept = shown?.symbol === symbol && points.length === 0 && bars.loading ? shown : null;
  const drawn = kept?.points ?? points;
  const drawnRange = kept?.range ?? range;
  const yearPoints = useMemo(() => lastDays(all, 366).map((p) => ({ t: p.t, v: p.close })), [all]);
  const returns = useMemo(() => periodReturns(all, price), [all, price]);
  const targetHistory = useMemo(() => (info?.targets.value?.history ?? []).map((p) => ({ t: p.t, v: p.target })), [info]);
  const stats = info?.stats.value;
  const name = stats?.name ?? info?.profile.value?.name ?? null;
  const meta = [stats?.exchange ?? info?.profile.value?.exchange, stats?.sector, stats?.industry ?? info?.profile.value?.industry, stats?.assetClass === "etf" ? "ETF" : stats?.assetClass === "mutualfunds" ? "Mutual fund" : stats?.assetClass === "index" ? "Market index" : stats?.assetClass === "crypto" ? "Cryptocurrency" : null].filter(Boolean).join(", ");
  const marketCap = stats?.marketCap ?? info?.profile.value?.marketCap ?? null;
  const rec = info?.recommendations.value?.[0];
  const isIndexPage = stats?.assetClass === "index";
  const isCryptoPage = stats?.assetClass === "crypto";
  /** Indexes and crypto: a price and news, but no company, analysts or holdings. */
  const priceOnly = isIndexPage || isCryptoPage;
  const steps = [
    { label: "Company details", done: info !== null },
    { label: "Price history", done: all.length > 0 || failed.length > 0, blocking: false },
    { label: "Live price", done: price !== null || Boolean(checked[symbol]) },
    // No price at all means no forecast will run; don't wait for one.
    { label: "Forecast", done: forecastFor === symbol || (Boolean(checked[symbol]) && price === null), blocking: false },
  ];

  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState<string | null>(null);

  if (error) {
    return (
      <div className="empty">
        <h1 className="title" style={{ marginBottom: 12 }}>{symbol}</h1>
        <p>{error}</p>
        <a className="btn btn-secondary" href={yahooUrl(symbol)} target="_blank" rel="noopener noreferrer">Look up {symbol} on Yahoo Finance<Icon name="out" /></a>
      </div>
    );
  }

  return (
    <PageGate key={symbol} title={symbol} steps={steps} shape="figures">
      <div className="page-head">
        <div>
          <h1 className="title">{symbol}</h1>
          {name && <p className="lede" style={{ marginTop: 2 }}>{name}</p>}
          <p className="cap">{[meta, marketCap !== null ? `market cap ${usd(marketCap, { compact: true })}` : ""].filter(Boolean).join(", ") || "Stock"}</p>
        </div>
        <div className="row">
          <button className="btn btn-quiet" onClick={() => ask(`What should I know about $${symbol} right now?`, { symbol })}>Ask about {symbol}</button>
          <a className="btn btn-quiet" href={yahooUrl(symbol)} target="_blank" rel="noopener noreferrer">Yahoo Finance<Icon name="out" /></a>
          <AddToDashboard label="Add chart" make={() => [{ type: "price", title: symbol, symbols: [symbol], range: "1Y", width: 6 }]} />
          <WatchButton symbol={symbol} name={name} />
          {!priceOnly && <AddButton open={adding} onOpen={() => { setAdding(true); setAdded(null); }} />}
        </div>
      </div>
      {added && <p className="cap mt-16" role="status">{added}</p>}
      <Reveal open={adding}>
        <AddToPortfolio symbol={symbol} onDone={(message) => { setAdding(false); setAdded(message); }} />
      </Reveal>

      <div className="section-head mt-32" style={{ alignItems: "flex-end" }}>
        <div>
          <div className="figure"><Roll text={priceOf(symbol, price)} /></div>
          <div className="row" style={{ marginTop: 2 }}>
            <Change amount={change} percent={change !== null && prevClose ? change / prevClose : null} money={!isIndexPage} />
            <span className="cap">{live?.fromTrade && lastTrade ? `trade ${timeAgo(live.time)}` : ext ? "at close" : "today"}</span>
          </div>
          {ext && (
            <div className="row" style={{ marginTop: 2 }} aria-label={ext.session === "pre" ? "Pre-market" : "After hours"}>
              <span className="num name">{priceOf(symbol, ext.price)}</span>
              <Change amount={ext.change} percent={ext.changePct} />
              <span className="cap">{ext.session === "pre" ? "pre-market" : "after hours"}{ext.asOf && `, ${ext.asOf}`}</span>
            </div>
          )}
        </div>
        <Seg label="History range" value={range} options={RANGE_KEYS} onChange={pickRange} />
      </div>
      <section aria-label="Price" className="price-chart" aria-busy={kept !== null}><Steady>
        {(intraday ? bars.failed : failed.length > 0) ? (
          <p className="cap">No price history available for {symbol}.</p>
        ) : (intraday ? bars.loading && drawn.length === 0 : histLoading && all.length === 0) ? (
          <div className="block-loading" style={{ height: 360 }} role="status" aria-label="Loading history" />
        ) : (
          <LineChart points={drawn} label={`${symbol} price`} height={360} money={!isIndexPage} intraday={isIntraday(drawnRange)} showVolume={!isIndexPage && (isIntraday(drawnRange) || RANGES[drawnRange] <= 731)} overlay={!isIntraday(drawnRange) && targetHistory.length ? { label: "Mean analyst target", points: targetHistory } : undefined} />
        )}
      </Steady></section>
      <div className="mt-24">
        <PerformanceStrip rows={returns} />
      </div>

      {!priceOnly && <section className="section">
        <div className="section-head"><h2 className="sect">Key statistics</h2></div>
        {!info ? <Loading /> : stats ? <KeyStatsGrid stats={stats} price={price} /> : <p className="cap">{info.stats.error ?? "No statistics for this symbol."}</p>}
      </section>}

      {!isCryptoPage && <section className="section">
        <div className="section-head"><h2 className="sect">Forecast</h2></div>
        <ForecastPanel
          exposures={price ? [{ symbol, value: price }] : []}
          runKey={`${symbol}:${price !== null}`}
          history={yearPoints}
          onSettled={onForecastSettled}
          money={!isIndexPage}
          onAskOutlook={() => ask(`Give me a bull, base and bear outlook for $${symbol} over the next 3 months. Use the forecast range${priceOnly ? "" : ", analyst targets"} and recent headlines, and name what would move it toward each case.`, { symbol })}
        />
      </section>}

      {!priceOnly && (
        <div className="halves">
          <section>
            <div className="section-head"><h2 className="sect">Analysts</h2></div>
            <h3 className="card-title">Price targets</h3>
            {!info ? <Loading /> : info.targets.value ? <TargetRange targets={info.targets.value.targets} price={price} /> : <p className="cap">{info.targets.error ?? "No analyst targets for this symbol."}</p>}
            <h3 className="card-title mt-24" style={{ marginBottom: 6 }}>Ratings</h3>
            {!info ? <Loading /> : rec ? <Ratings rec={rec} /> : <p className="cap">{info.recommendations.error ?? "No ratings for this symbol."}</p>}
          </section>
          <section>
            <div className="section-head"><h2 className="sect">Earnings</h2></div>
            {!info ? <Loading /> : <EarningsChart rows={info.earnings.value ?? []} />}
          </section>
        </div>
      )}

      <section className="section">
        <div className="section-head" style={{ marginBottom: 4 }}><h2 className="sect">{isIndexPage ? "Market news" : isCryptoPage ? "Crypto news" : "News"}</h2></div>
        {!info ? (
          <Loading />
        ) : info.news.value?.length ? (
          <ul className="two-up">
            {info.news.value.map((n) => (
              <li key={n.url}>
                <a className="headline" href={n.url} target="_blank" rel="noopener noreferrer">
                  <span className="name">{n.headline}</span>
                  <span className="cap">{n.source}, {timeAgo(n.time)}</span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="cap">{info.news.error ?? "No company news in the last 10 days."}</p>
        )}
      </section>

      <div className="halves">
        {!priceOnly && (
          <section>
            <div className="section-head"><h2 className="sect">Peers</h2></div>
            {!info ? <Loading /> : <Peers symbols={info.peers.value ?? []} />}
          </section>
        )}
        <section>
          <div className="section-head"><h2 className="sect">More on Yahoo Finance</h2></div>
          <YahooLinks symbol={symbol} />
        </section>
      </div>
    </PageGate>
  );
}

const Loading = () => <div className="block-loading" role="status" aria-label="Loading" />;

/** Portfolios synced from a brokerage can't take lots by hand. */
const useEditablePortfolios = () => usePortfolios().portfolios.filter((p) => !p.link);

function AddButton({ open, onOpen }: { open: boolean; onOpen: () => void }) {
  const any = useEditablePortfolios().length > 0;
  return any ? <button className="btn btn-primary" onClick={onOpen} disabled={open} aria-expanded={open}>Add to portfolio</button> : null;
}

function AddToPortfolio({ symbol, onDone }: { symbol: string; onDone: (message: string | null) => void }) {
  const { mutate } = usePortfolios();
  const portfolios = useEditablePortfolios();
  const [target, setTarget] = useState("");
  const chosen = portfolios.find((p) => p.id === (target || portfolios[0]?.id));

  return (
    <div className="card stack mt-24">
      <label className="field" style={{ maxWidth: 320 }}>
        <span className="field-label">Portfolio</span>
        <Select value={chosen?.id ?? ""} onChange={(e) => setTarget(e.target.value)}>
          {portfolios.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
      </label>
      {chosen && (
        <HoldingForm
          key={chosen.id}
          kind={chosen.kind}
          fixedSymbol={symbol}
          submitLabel={`Add ${symbol}`}
          onCancel={() => onDone(null)}
          onSubmit={async (values) => {
            await mutate(() => addHolding(chosen.id, values));
            onDone(`Added to ${chosen.name}.`);
          }}
        />
      )}
    </div>
  );
}
