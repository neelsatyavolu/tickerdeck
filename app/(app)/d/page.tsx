"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useDashboards } from "@/components/Dashboards";
import { PageGate } from "@/components/PageGate";
import { usePortfolios } from "@/components/Portfolios";
import { SymbolSearch } from "@/components/SymbolSearch";
import { Thumb } from "@/components/dashboard/Thumb";
import { ErrorText, Select } from "@/components/ui";
import { useWatchlist } from "@/components/Watchlist";
import { PANEL_META } from "@/lib/dashboard/schema";
import { buildTemplate, TEMPLATES } from "@/lib/dashboard/templates";
import { listPortfolios } from "@/lib/client/portfolios";
import { listWatchlists } from "@/lib/client/watchlist";
import { timeAgo } from "@/lib/format";

type Portfolios = Awaited<ReturnType<typeof listPortfolios>>;
type Lists = Awaited<ReturnType<typeof listWatchlists>>;

function templateData(portfolios: Portfolios, lists: Lists, symbol?: string, source?: string) {
  return {
    portfolios: portfolios.map((p) => ({ id: p.id, name: p.name, symbols: [...new Set(p.holdings.filter((h) => h.shares > 0).map((h) => h.symbol))] })),
    watchlist: (lists.find((l) => l.is_primary)?.items ?? []).map((w) => w.symbol),
    watchlists: lists.filter((l) => !l.is_primary).map((l) => ({ id: l.id, name: l.name, symbols: l.items.map((i) => i.symbol) })),
    symbol,
    source,
  };
}

/** A layout's panels, or none while there is nothing held or watched to fill it with. */
function draw(id: string, data: ReturnType<typeof templateData>) {
  try {
    return buildTemplate(id, data).panels;
  } catch {
    return [];
  }
}

export default function DashboardsPage() {
  const { dashboards, loading, error, create } = useDashboards();
  const { portfolios } = usePortfolios();
  const { lists } = useWatchlist();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deepDive, setDeepDive] = useState("");
  const [blankName, setBlankName] = useState("");
  const [wallSource, setWallSource] = useState("all");

  const start = async (key: string, make: () => Promise<string>) => {
    setBusy(key);
    setActionError(null);
    try {
      router.push(`/d/${await make()}`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Couldn't create the dashboard.");
      setBusy(null);
    }
  };

  const fromTemplate = (id: string, symbol?: string, source?: string) =>
    start(id, async () => {
      // Read the latest portfolios and watchlist, in case they changed in another tab.
      const [freshPortfolios, freshLists] = await Promise.all([listPortfolios().catch(() => portfolios), listWatchlists().catch(() => lists)]);
      const t = buildTemplate(id, templateData(freshPortfolios, freshLists, symbol, source));
      return create(t.name, t.panels);
    });
  /** What each layout would look like with what the user holds and watches now. */
  const drawings = useMemo(
    () => Object.fromEntries(TEMPLATES.map((t) => [t.id, draw(t.id, templateData(portfolios, lists, t.needsSymbol ? "AAPL" : undefined, t.needsSource ? "all" : undefined))])),
    [portfolios, lists],
  );

  return (
    <PageGate title="dashboards" steps={[{ label: "Dashboards", done: !loading }]}>
      <div className="page-head">
        <div>
          <h1 className="title">Dashboards</h1>
          <p className="cap">{dashboards.length} dashboard{dashboards.length === 1 ? "" : "s"}</p>
        </div>
      </div>
      <ErrorText error={error ?? actionError} />

      {dashboards.length > 0 && (
        <ul className="list cascade mt-16">
          {dashboards.map((d) => (
            <li key={d.id}>
              <Link href={`/d/${d.id}`} className="layout-row">
                <Thumb panels={d.panels} />
                <span>
                  <span className="name">{d.name}</span>
                  <span className="cap" style={{ display: "block" }}>
                    {d.panels.length} panel{d.panels.length === 1 ? "" : "s"}{d.panels.length > 0 && `: ${[...new Set(d.panels.map((p) => PANEL_META[p.type].label))].join(", ").toLowerCase()}`}
                  </span>
                </span>
                <span className="cap">{timeAgo(Date.parse(d.updated_at))}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <section className="section">
        <div className="section-head" style={{ marginBottom: 4 }}><h2 className="sect">New dashboard</h2></div>
        <ul className="list">
          {TEMPLATES.map((t) => (
            <li key={t.id}>
              <div className="layout-row">
                <Thumb panels={drawings[t.id]} />
                <div>
                  <h3 className="name">{t.name}</h3>
                  <p className="cap">{t.description}</p>
                </div>
                {t.needsSource ? (
                  <div className="row">
                    <Select value={wallSource} onChange={(e) => setWallSource(e.target.value)} aria-label={`Symbols for the ${t.noun ?? "wall"}`}>
                      <option value="all">All holdings and watchlists</option>
                      {lists.map((l) => <option key={l.id} value={l.is_primary ? "watchlist" : `list:${l.id}`}>{l.is_primary ? "Watchlist" : `List: ${l.name}`}</option>)}
                      {portfolios.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </Select>
                    <button className="btn btn-secondary" disabled={busy !== null} onClick={() => fromTemplate(t.id, undefined, wallSource)}>{busy === t.id ? "Creating" : "Create"}</button>
                  </div>
                ) : t.needsSymbol ? (
                  <div className="row">
                    <SymbolSearch placeholder="Pick a ticker" keepValue onSelect={(s) => setDeepDive(s)} width={180} />
                    <button className="btn btn-secondary" disabled={!deepDive || busy !== null} onClick={() => fromTemplate(t.id, deepDive)}>{busy === t.id ? "Creating" : "Create"}</button>
                  </div>
                ) : (
                  <div><button className="btn btn-secondary" disabled={busy !== null} onClick={() => fromTemplate(t.id)}>{busy === t.id ? "Creating" : "Use this layout"}</button></div>
                )}
              </div>
            </li>
          ))}
          <li>
            <div className="layout-row">
              <Thumb panels={[]} />
              <div>
                <h3 className="name">Blank</h3>
                <p className="cap">Start empty and add panels yourself, or ask the assistant to build them.</p>
              </div>
              <form className="row" onSubmit={(e) => { e.preventDefault(); start("blank", () => create(blankName.trim() || "My dashboard")); }}>
                <input className="input" style={{ maxWidth: 180 }} placeholder="Name" value={blankName} maxLength={80} onChange={(e) => setBlankName(e.target.value)} aria-label="Dashboard name" />
                <button className="btn btn-secondary" disabled={busy !== null}>{busy === "blank" ? "Creating" : "Create"}</button>
              </form>
            </div>
          </li>
        </ul>
      </section>
    </PageGate>
  );
}
