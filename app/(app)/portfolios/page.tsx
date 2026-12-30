"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useLivePrices } from "@/components/LivePrices";
import { ImportCsv } from "@/components/ImportCsv";
import { PageGate } from "@/components/PageGate";
import { KIND_LABEL, PortfolioForm } from "@/components/PortfolioForm";
import { usePortfolios } from "@/components/Portfolios";
import { Reveal, Roll } from "@/components/motion";
import { Change, ErrorText, Stat } from "@/components/ui";
import { createPortfolio } from "@/lib/client/portfolios";
import { aggregatePositions, portfolioTotals, uniqueSymbols } from "@/lib/portfolio/math";
import { pct, signedUsd, tone, usd } from "@/lib/format";

export default function PortfoliosPage() {
  const { portfolios, loading, error, mutate } = usePortfolios();
  const allSymbols = uniqueSymbols(portfolios);
  const { prices, checked } = useLivePrices(allSymbols);
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const router = useRouter();

  const rows = useMemo(
    () =>
      portfolios.map((p) => {
        const positions = aggregatePositions(p.holdings, prices);
        return { p, positions, totals: portfolioTotals(p, positions) };
      }),
    [portfolios, prices],
  );

  // Headline numbers cover money portfolios (holdings + paper), not watchlists.
  const money = rows.filter((r) => r.p.kind !== "watchlist");
  const value = money.reduce((s, r) => s + r.totals.marketValue + r.totals.cash, 0);
  const day = money.reduce((s, r) => s + r.totals.dayChange, 0);
  const gain = money.reduce((s, r) => s + r.totals.totalGain, 0);
  const basis = money.reduce((s, r) => s + (r.p.kind === "paper" && r.p.starting_cash ? r.p.starting_cash : r.totals.cost), 0);

  const steps = [
    { label: "Portfolios", done: !loading },
    { label: "Live prices", done: !loading && allSymbols.every((s) => prices[s] || checked[s]) },
  ];

  return (
    <PageGate title="portfolios" steps={steps} shape="figures">
      <div className="page-head">
        <h1 className="title">Portfolios</h1>
        {portfolios.length > 0 && !creating && !importing && (
          <div className="row">
            <button className="btn btn-secondary" onClick={() => setImporting(true)}>Import CSV</button>
            <button className="btn btn-primary" onClick={() => setCreating(true)}>New portfolio</button>
          </div>
        )}
      </div>
      <ErrorText error={error} />

      <Reveal open={creating}>
        <div className="mt-24">
          <PortfolioForm
            submitLabel="Create"
            onCancel={() => setCreating(false)}
            onSubmit={async (values) => {
              const id = await mutate(() => createPortfolio(values));
              setCreating(false);
              router.push(`/p/${id}`);
            }}
          />
        </div>
      </Reveal>
      <Reveal open={importing}>
        <div className="mt-24">
          <ImportCsv onCancel={() => setImporting(false)} onDone={(id) => { setImporting(false); router.push(`/p/${id}`); }} />
        </div>
      </Reveal>

      {portfolios.length === 0 && !creating && !importing && (
        <div className="empty">
          <p>Track what you own, follow a watchlist, or test a what-if basket with paper money. You can also bring your portfolios over from Yahoo Finance.</p>
          <div className="row">
            <button className="btn btn-primary" onClick={() => setCreating(true)}>New portfolio</button>
            <button className="btn btn-secondary" onClick={() => setImporting(true)}>Import CSV</button>
          </div>
        </div>
      )}

      {rows.length > 0 && (
        <>
          <div className="figures mt-32">
            <Stat
              lead
              label="All portfolios"
              value={<Roll text={usd(value)} />}
              sub={<><Change amount={day} percent={value - day > 0 ? day / (value - day) : null} /> today</>}
            />
            <Stat label="Total gain" value={signedUsd(gain)} valueTone={tone(gain)} sub={pct(basis > 0 ? gain / basis : null)} />
            <Stat label="Positions" value={money.reduce((s, r) => s + r.positions.filter((x) => x.shares > 0).length, 0)} sub={`In ${money.length} portfolio${money.length === 1 ? "" : "s"}`} />
            <Stat label="Symbols" value={allSymbols.length} sub="Held or followed" />
          </div>

          <div className="table-wrap mt-32">
            <table className="data reflow unsorted">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Positions</th>
                  <th scope="col">Today</th>
                  <th scope="col">Total gain</th>
                  <th scope="col">Value</th>
                </tr>
              </thead>
              <tbody className="cascade">
                {rows.map(({ p, positions, totals }) => {
                  const watch = p.kind === "watchlist";
                  return (
                    <tr key={p.id} className="linked">
                      <td className="lead-name">
                        <Link href={`/p/${p.id}`} className="name">{p.name}</Link>
                        <div className="cap">{p.link ? p.link.institution : KIND_LABEL[p.kind]}</div>
                      </td>
                      <td data-label="Positions">{positions.length}</td>
                      <td data-label="Today"><Change percent={totals.dayChangePct} /></td>
                      <td data-label="Total gain">{watch ? "—" : <Change amount={totals.totalGain} />}</td>
                      <td className="lead-figure">{watch ? "—" : usd(totals.marketValue + totals.cash)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </PageGate>
  );
}
