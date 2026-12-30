"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PageGate } from "@/components/PageGate";
import { usePortfolios } from "@/components/Portfolios";
import { Working } from "@/components/Icon";
import { useShuffle } from "@/components/motion";
import { ErrorText, Seg } from "@/components/ui";
import { useWatchlist } from "@/components/Watchlist";
import { INSIGHT_CATEGORIES, isStale, type Insight, type InsightSet } from "@/lib/ai/insights";
import { effortOf, useAiPrefs, type Provider } from "@/lib/client/aiPrefs";
import { api, postJson } from "@/lib/client/api";
import { timeAgo } from "@/lib/format";
import { uniqueSymbols } from "@/lib/portfolio/math";

// AI insights: short findings about what you hold and watch, and the market,
// written by your connected ChatGPT or Grok subscription. The latest set is
// saved, so it shows at once; it is rewritten on Refresh, or when you open the
// page and it is over a day old.

type Status = Record<Provider, boolean>;
const ALL = "All";
const PROVIDER_LABEL: Record<Provider, string> = { codex: "ChatGPT", grok: "Grok" };
const TONE_LABEL: Record<Insight["tone"], string> = { up: "Good news", down: "Bad news", neutral: "Neutral" };

const hostOf = (url: string) => new URL(url).hostname.replace(/^www\./, "");

async function loadStatus(): Promise<Status> {
  try {
    return (await fetch("/api/ai/status").then((r) => r.json())) as Status;
  } catch {
    return { codex: false, grok: false };
  }
}

const DOT: Record<Insight["tone"], string> = { up: "dot ok", down: "dot err", neutral: "dot" };

function Finding({ insight, mine }: { insight: Insight; mine: Set<string> }) {
  const { symbols, sources } = insight;
  return (
    <article className="insight-card">
      <div className="insight-kind cap">
        <span className={DOT[insight.tone]} role="img" aria-label={TONE_LABEL[insight.tone]} />
        {insight.category}
      </div>
      <div>
        <h2>{insight.title}</h2>
        <p>{insight.body}</p>
      </div>
      {(symbols.length > 0 || sources.length > 0) && (
        <div>
          {symbols.length > 0 && (
            <div className="news-tickers">
              {symbols.map((s) => (
                <Link key={s} href={`/s/${encodeURIComponent(s)}`} className={mine.has(s) ? "chip mine" : "chip"}>{s}</Link>
              ))}
            </div>
          )}
          {sources.length > 0 && (
            <div className="insight-sources">
              {sources.map((s) => (
                <a key={s.url} className="link" href={s.url} target="_blank" rel="noopener noreferrer">{s.title ?? hostOf(s.url)}</a>
              ))}
            </div>
          )}
        </div>
      )}
    </article>
  );
}

export default function InsightsPage() {
  const { portfolios, loading: loadingPortfolios } = usePortfolios();
  const { lists, loading: loadingWatch } = useWatchlist();
  const prefs = useAiPrefs();
  const [saved, setSaved] = useState<{ set: InsightSet | null } | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>(ALL);
  const autoRan = useRef(false);

  useEffect(() => {
    let cancelled = false;
    api<InsightSet | null>("/api/ai/insights")
      .then((set) => !cancelled && setSaved({ set }))
      .catch((err) => {
        if (cancelled) return;
        setSaved({ set: null });
        setError(err instanceof Error ? err.message : "Could not load insights.");
      });
    loadStatus().then((s) => !cancelled && setStatus(s));
    return () => {
      cancelled = true;
    };
  }, []);

  const ready = !loadingPortfolios && !loadingWatch;
  const mine = useMemo(() => new Set([...uniqueSymbols(portfolios), ...lists.flatMap((l) => l.items.map((i) => i.symbol))]), [portfolios, lists]);
  // The provider to use: the saved default if it's connected, else whichever is.
  const provider: Provider | null =
    prefs.provider && status?.[prefs.provider] ? prefs.provider : status?.codex ? "codex" : status?.grok ? "grok" : null;
  const model = provider ? prefs.model[provider] : undefined;
  const effort = provider ? effortOf(prefs, provider) : undefined;
  const fast = provider === "codex" && prefs.fast;

  const generate = useCallback(async () => {
    if (!provider) return;
    setBusy(true);
    setError(null);
    try {
      const set = await postJson<InsightSet>("/api/ai/insights", { provider, model, effort, fast });
      setSaved({ set });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not write insights.");
    } finally {
      setBusy(false);
    }
  }, [provider, model, effort, fast]);

  // Once per visit: write a set if there is none, or the saved one is over a day old.
  const set = saved?.set ?? null;
  const canWrite = ready && saved !== null && provider !== null && mine.size > 0;
  useEffect(() => {
    if (!canWrite || autoRan.current) return;
    const t = setTimeout(() => {
      autoRan.current = true;
      if (!set || isStale(set.generated_at)) void generate();
    }, 0);
    return () => clearTimeout(t);
  }, [canWrite, set, generate]);

  const insights = useMemo(() => set?.insights ?? [], [set]);
  const filters = useMemo(() => [ALL, ...INSIGHT_CATEGORIES.filter((c) => insights.some((i) => i.category === c))], [insights]);
  const active = filters.includes(filter) ? filter : ALL;
  const shown = active === ALL ? insights : insights.filter((i) => i.category === active);
  const steps = [
    { label: "Your portfolios and watchlists", done: ready },
    { label: "Saved insights", done: saved !== null && status !== null },
  ];

  const list = useShuffle<HTMLUListElement>(shown.map((x) => x.title).join("|"));

  return (
    <PageGate title="insights" steps={steps}>
      <div className="page-head">
        <div>
          <h1 className="title">AI insights</h1>
          <p className="cap">
            {set ? `Written ${timeAgo(Date.parse(set.generated_at))} by ${PROVIDER_LABEL[set.provider]} (${set.model})` : "Written by your ChatGPT or Grok subscription"}
          </p>
        </div>
        <div className="row">
          {filters.length > 2 && <Seg label="Category" value={active} options={filters} onChange={setFilter} />}
          <button type="button" className={set ? "btn btn-secondary" : "btn btn-primary"} onClick={generate} disabled={busy || !canWrite}>
            {busy ? "Writing…" : set ? "Refresh" : "Write insights"}
          </button>
        </div>
      </div>

      <ErrorText error={error} />
      {busy && (
        <div role="status" className="mt-24">
          <Working>Reading your holdings and the market. This usually takes about a minute{set ? ", and these insights stay until the new ones are ready" : ""}.</Working>
        </div>
      )}
      {status && !provider && (
        <p className="mt-24 measure">
          Insights are written with your own ChatGPT or Grok subscription. <Link className="link" href="/settings">Connect one in Settings</Link>{set ? " to refresh them." : " to get started."}
        </p>
      )}
      {ready && provider && mine.size === 0 && (
        <p className="mt-24 measure">Hold or watch a few stocks and insights about them show up here.</p>
      )}

      {ready && provider && mine.size > 0 && !set && !busy && (
        <div className="empty">
          <p>A short read on what you hold and watch: what moved, why, and what to look at next. Writing it usually takes about a minute.</p>
        </div>
      )}

      {shown.length > 0 && (
        <ul className="insight-list mt-16 cascade" ref={list}>
          {shown.map((insight) => <li key={`${insight.category}:${insight.title}`} data-key={insight.title}><Finding insight={insight} mine={mine} /></li>)}
        </ul>
      )}
      {set && (
        <p className="cap measure mt-24">
          An AI model wrote these from your portfolio data, market data and web pages. It can get things wrong, and none of this is financial advice.
        </p>
      )}
    </PageGate>
  );
}
