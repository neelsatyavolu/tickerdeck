"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useAssistant } from "@/components/Assistant";
import { LineChart } from "@/components/charts/LineChart";
import { Sparkline } from "@/components/charts/Sparkline";
import { useHistories } from "@/components/useHistory";
import { holdingsValueSeries } from "@/lib/portfolio/history";
import { PanelView } from "@/components/dashboard/PanelViews";
import { useDashboards } from "@/components/Dashboards";
import { useLivePrices } from "@/components/LivePrices";
import { PageGate } from "@/components/PageGate";
import { usePortfolios } from "@/components/Portfolios";
import { Roll } from "@/components/motion";
import { Change, Stat } from "@/components/ui";
import { useOverviews } from "@/components/useOverviews";
import { useWatchlist } from "@/components/Watchlist";
import { prefetchStock } from "@/lib/client/prefetch";
import type { Panel } from "@/lib/dashboard/schema";
import { pct, priceOf, signedUsd, timeAgo, tone, usd } from "@/lib/format";
import { INDEXES } from "@/lib/market/indexes";
import { greeting, marketStatus } from "@/lib/marketHours";
import { aggregatePositions, portfolioTotals, uniqueSymbols } from "@/lib/portfolio/math";

// Home: one clean screen that pulls together markets, your money, what's
// moving in what you hold and watch, news, and shortcuts to everything else.

const MARKETS = ["^GSPC", "^DJI", "^IXIC", "^RUT", "^VIX"];
/** Names that fit the strip; the full one is in the title. */
const SHORT_NAME: Record<string, string> = { "^DJI": "Dow Jones", "^VIX": "Volatility (VIX)" };
const MAX_HEAT = 40;
const MAX_HOLDINGS = 6;

/** A part of the page. `order` is its place in the single column on a phone. */
function Section({ title, order, action, card, children }: { title: string; order: number; action?: React.ReactNode; card?: boolean; children: React.ReactNode }) {
  return (
    <section className={`o-${order}${card ? " card" : ""}`} aria-label={title}>
      <div className="card-head">
        <h2 className="card-title">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

const More = ({ href, children }: { href: string; children: React.ReactNode }) => <Link className="btn btn-quiet sm btn-edge" href={href}>{children}</Link>;

export default function Home() {
  const { portfolios, loading: loadingPortfolios } = usePortfolios();
  const { primary, loading: loadingWatch } = useWatchlist();
  const { dashboards } = useDashboards();
  const { ask } = useAssistant();
  const [now] = useState(() => new Date());

  const held = useMemo(() => uniqueSymbols(portfolios.filter((p) => p.kind !== "watchlist")), [portfolios]);
  const watched = useMemo(() => primary?.items.map((i) => i.symbol) ?? [], [primary]);
  const everything = useMemo(() => [...new Set([...held, ...watched])], [held, watched]);
  // Indexes live in the markets strip; the panels below are about securities.
  const securities = useMemo(() => everything.filter((s) => !s.startsWith("^")), [everything]);
  const watchedSecurities = useMemo(() => watched.filter((s) => !s.startsWith("^")), [watched]);
  const { prices, checked } = useLivePrices([...MARKETS, ...everything]);
  const { map: overviews, ready: trendsReady } = useOverviews([...MARKETS, ...watchedSecurities.slice(0, 6)]);

  const money = useMemo(() => {
    const rows = portfolios
      .filter((p) => p.kind !== "watchlist")
      .map((p) => {
        const positions = aggregatePositions(p.holdings, prices);
        return { p, totals: portfolioTotals(p, positions) };
      });
    const value = rows.reduce((s, r) => s + r.totals.marketValue + r.totals.cash, 0);
    const day = rows.reduce((s, r) => s + r.totals.dayChange, 0);
    const gain = rows.reduce((s, r) => s + r.totals.totalGain, 0);
    const basis = rows.reduce((s, r) => s + (r.p.kind === "paper" && r.p.starting_cash ? r.p.starting_cash : r.totals.cost), 0);
    // Every holding across those portfolios, biggest dollar move of the day first.
    const holdings = aggregatePositions(rows.flatMap((r) => r.p.holdings), prices)
      .filter((h) => h.shares > 0 && h.dayChange !== null)
      .sort((a, b) => Math.abs(b.dayChange ?? 0) - Math.abs(a.dayChange ?? 0));
    return { rows, value, day, gain, basis, holdings };
  }, [portfolios, prices]);

  // What today's combined holdings were worth over the last 3 months.
  const shares = useMemo(() => {
    const out: Record<string, number> = {};
    for (const p of portfolios) if (p.kind !== "watchlist") for (const h of p.holdings) out[h.symbol] = (out[h.symbol] ?? 0) + h.shares;
    return out;
  }, [portfolios]);
  const { data: valueHist } = useHistories(Object.keys(shares).filter((s) => shares[s] > 0), "3mo");
  const valueSeries = useMemo(() => holdingsValueSeries(valueHist, shares), [valueHist, shares]);

  const status = marketStatus(now);
  const recentDashboards = [...dashboards].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 4);
  const panel = (type: Panel["type"], symbols: string[]): Panel => ({ id: `home-${type}`, type, symbols, width: 12 });
  const empty = !loadingPortfolios && !loadingWatch && everything.length === 0;

  const steps = [
    { label: "Portfolios and watchlist", done: !loadingPortfolios && !loadingWatch },
    { label: "Live prices", done: [...MARKETS, ...everything].every((s) => prices[s] || checked[s]) },
    { label: "Market trends", done: trendsReady, blocking: false },
  ];

  return (
    <PageGate title="home" steps={steps} shape="split">
      <div className="page-head">
        <div>
          <h1 className="title">{greeting(now)}</h1>
          <p className="cap">{now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}. {status.label.replace(" · ", ", ")}</p>
        </div>
      </div>

      <div className="strip markets mt-24" role="list" aria-label="Markets">
        {MARKETS.map((s) => {
          const name = INDEXES.find((i) => i.symbol === s)?.name ?? s;
          const live = prices[s];
          const change = live && live.prevClose ? live.price / live.prevClose - 1 : null;
          return (
            <Link key={s} href={`/s/${encodeURIComponent(s)}`} role="listitem" onMouseEnter={() => prefetchStock(s)}>
              <span className="cap" title={name}>{SHORT_NAME[s] ?? name}</span>
              <span className="value">{priceOf(s, live?.price ?? null)}</span>
              <span className={`num move ${tone(change)}`}>{pct(change)}</span>
              <Sparkline values={overviews[s]?.spark.slice(-22) ?? []} width={64} height={28} label={`${name}, 1 month`} />
            </Link>
          );
        })}
      </div>

      {empty && (
        <div className="empty mt-24">
          <p>Welcome. Track what you own, follow a few tickers, or bring your portfolios over from Yahoo Finance.</p>
          <div className="row">
            <Link className="btn btn-primary" href="/portfolios">Create a portfolio</Link>
            <Link className="btn btn-secondary" href="/portfolios">Import CSV</Link>
            <Link className="btn btn-secondary" href="/watchlist">Start a watchlist</Link>
          </div>
        </div>
      )}

      <div className="home-grid">
        <div className="home-main">
          {money.rows.length > 0 && (
            <Section title="Your money" order={1} action={<More href="/portfolios">All portfolios</More>}>
              <div className="figures">
                <div className="stat lead">
                  <div className="figure"><Roll text={usd(money.value)} /></div>
                  <div style={{ marginTop: 2 }}>
                    <Change amount={money.day} percent={money.value - money.day > 0 ? money.day / (money.value - money.day) : null} /> <span className="cap">today</span>
                  </div>
                </div>
                <Stat label="Total gain" value={signedUsd(money.gain)} valueTone={tone(money.gain)} sub={pct(money.basis > 0 ? money.gain / money.basis : null)} />
              </div>
              {valueSeries.length > 1 && (
                <div className="mt-16">
                  <LineChart points={valueSeries} label="Your holdings, 3 months" height={240} />
                </div>
              )}
              <ul className="list mt-16">
                {money.rows.slice(0, 5).map(({ p, totals }) => (
                  <li key={p.id}>
                    <Link href={`/p/${p.id}`} className="entry">
                      <span className="name">{p.name}{p.kind === "paper" && <span className="cap">Paper</span>}</span>
                      <span className="num">{usd(totals.marketValue + totals.cash)}</span>
                      <span className={`num ${tone(totals.dayChangePct)}`}>{pct(totals.dayChangePct)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {securities.length >= 2 && (
            <Section title="Everything you hold and watch" order={5}>
              <PanelView panel={panel("heatmap", securities.slice(0, MAX_HEAT))} />
            </Section>
          )}

          <Section title="Market news" order={6}>
            <PanelView panel={panel("news", ["^GSPC"])} />
          </Section>
        </div>

        <div className="home-side cascade">
          {securities.length >= 2 && (
            <Section title="Movers today" order={2} card>
              <PanelView panel={panel("movers", securities.slice(0, MAX_HEAT))} />
            </Section>
          )}

          {money.holdings.length > 0 && (
            <Section title="Holdings today" order={3} card>
              <ul className="list">
                {money.holdings.slice(0, MAX_HOLDINGS).map((h) => (
                  <li key={h.symbol}>
                    <Link href={`/s/${encodeURIComponent(h.symbol)}`} className="entry" onMouseEnter={() => prefetchStock(h.symbol)}>
                      <span className="name">{h.symbol}</span>
                      <span className={`num ${tone(h.dayChange)}`}>{signedUsd(h.dayChange)}</span>
                      <span className={`num ${tone(h.dayChangePct)}`}>{pct(h.dayChangePct)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {watchedSecurities.length > 0 && (
            <Section title={primary?.name ?? "Watchlist"} order={4} card action={<More href="/watchlist">Open</More>}>
              <ul className="list">
                {watchedSecurities.slice(0, 6).map((s) => {
                  const live = prices[s];
                  const change = live && live.prevClose ? live.price / live.prevClose - 1 : null;
                  return (
                    <li key={s}>
                      <Link href={`/s/${encodeURIComponent(s)}`} className="entry spark" onMouseEnter={() => prefetchStock(s)}>
                        <span className="name">{s}</span>
                        <Sparkline values={overviews[s]?.spark ?? []} width={64} height={20} label={`${s}, 3 months`} />
                        <span className="num">{priceOf(s, live?.price ?? null)}</span>
                        <span className={`num ${tone(change)}`}>{pct(change)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Section>
          )}

          <Section title="Jump back in" order={7} card>
            {recentDashboards.length > 0 && (
              <ul className="list" style={{ marginBottom: 12 }}>
                {recentDashboards.map((d) => (
                  <li key={d.id}>
                    <Link href={`/d/${d.id}`} className="entry" style={{ gridTemplateColumns: "minmax(0, 1fr) auto" }}>
                      <span className="name">{d.name}</span>
                      <span className="cap">{timeAgo(Date.parse(d.updated_at))}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <div className="row">
              <button className="btn btn-secondary" onClick={() => ask("Give me a quick briefing on today: how the market and my holdings are doing, and anything notable in the news.")}>
                Ask AI for today&apos;s briefing
              </button>
              <Link className="btn btn-secondary" href="/d">New dashboard</Link>
              <Link className="btn btn-secondary" href="/portfolios">New portfolio</Link>
              <Link className="btn btn-secondary" href="/watchlist">Watchlists</Link>
            </div>
          </Section>
        </div>
      </div>
    </PageGate>
  );
}
