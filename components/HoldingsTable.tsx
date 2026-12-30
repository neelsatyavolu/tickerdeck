"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import { pct, shares, signedUsd, tone, usd } from "@/lib/format";
import { prefetchStock } from "@/lib/client/prefetch";
import { yahooUrl } from "@/lib/links";
import type { Position } from "@/lib/portfolio/math";
import type { Holding, Portfolio } from "@/lib/portfolio/types";
import { deleteHolding, updateHolding } from "@/lib/client/portfolios";
import { HoldingForm } from "./HoldingForm";
import { usePortfolios } from "./Portfolios";
import { Icon } from "./Icon";
import { Reveal } from "./motion";
import { ConfirmButton, ErrorText } from "./ui";

type Props = { portfolio: Portfolio; positions: Position[] };

export function HoldingsTable({ portfolio, positions }: Props) {
  const { mutate } = usePortfolios();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isWatch = portfolio.kind === "watchlist";
  const synced = Boolean(portfolio.link);
  const lotsBySymbol = (s: string) => portfolio.holdings.filter((h) => h.symbol === s);
  const maxWeight = Math.max(...positions.map((p) => p.weight ?? 0), 0.0001);

  const remove = async (h: Holding) => {
    setError(null);
    try {
      await mutate(() => deleteHolding(h.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete.");
    }
  };

  const cols = isWatch ? 4 : 8;

  return (
    <div>
      <ErrorText error={error} />
      <div className="table-wrap">
        <table className="data reflow unsorted">
          <thead>
            <tr>
              <th scope="col">Symbol</th>
              {!isWatch && <th scope="col">Shares</th>}
              {!isWatch && <th scope="col">Average cost</th>}
              <th scope="col">Price</th>
              <th scope="col">Today</th>
              {!isWatch && <th scope="col">Total gain</th>}
              {isWatch ? <th scope="col">Lots</th> : <th scope="col">Weight</th>}
              {!isWatch && <th scope="col">Value</th>}
            </tr>
          </thead>
          <tbody>
            {positions.map((p) => {
              const lots = lotsBySymbol(p.symbol);
              const open = expanded === p.symbol;
              return (
                <Fragment key={p.symbol}>
                  <tr>
                    <td className="lead-name">
                      <span className="symbol">
                        <button className="toggle" onClick={() => setExpanded(open ? null : p.symbol)} aria-expanded={open} aria-label={`${open ? "Hide" : "Show"} ${p.symbol} lots`}><Icon name="right" /></button>
                        <Link className="name" href={`/s/${encodeURIComponent(p.symbol)}`} onMouseEnter={() => prefetchStock(p.symbol)}>{p.symbol}</Link>
                        <a href={yahooUrl(p.symbol)} target="_blank" rel="noopener noreferrer" className="out" aria-label={`${p.symbol} on Yahoo Finance`} title="Yahoo Finance"><Icon name="out" /></a>
                      </span>
                    </td>
                    {!isWatch && <td data-label="Shares">{shares(p.shares)}</td>}
                    {!isWatch && <td data-label="Average cost">{usd(p.avgCost)}</td>}
                    <td data-label="Price">{usd(p.price)}</td>
                    <td className={tone(p.dayChangePct)} data-label="Today">{pct(p.dayChangePct)}</td>
                    {!isWatch && (
                      <td data-label="Total gain">
                        <span className={tone(p.totalGain)}>{signedUsd(p.totalGain)}</span> <span className="mute">{pct(p.totalGainPct, 1)}</span>
                      </td>
                    )}
                    {isWatch ? (
                      <td data-label="Lots">{lots.length}</td>
                    ) : (
                      <td data-label="Weight">
                        <span className="weight">
                          <span className="bar" style={{ width: `${Math.round(((p.weight ?? 0) / maxWeight) * 56)}px` }} aria-hidden="true" />
                          {p.weight === null ? "—" : `${(p.weight * 100).toFixed(1)}%`}
                        </span>
                      </td>
                    )}
                    {!isWatch && <td className="lead-figure">{usd(p.marketValue)}</td>}
                  </tr>
                  <tr className="fold">
                    <td colSpan={cols}>
                      <Reveal open={open}>
                        <ul className="lots">
                          {lots.map((h) => (
                            <li key={h.id}>
                              {editing === h.id ? (
                                <div className="lot-form">
                                  <HoldingForm
                                    kind={portfolio.kind}
                                    initial={h}
                                    submitLabel="Save lot"
                                    onCancel={() => setEditing(null)}
                                    onSubmit={async (values) => {
                                      await mutate(() => updateHolding(h.id, values));
                                      setEditing(null);
                                    }}
                                  />
                                </div>
                              ) : (
                                <div className="lot">
                                  <span>{h.bought_at ?? "No date"}</span>
                                  <span>{isWatch ? "" : `${shares(h.shares)} shares`}</span>
                                  <span>{isWatch ? "" : `${usd(h.cost_basis)} each`}</span>
                                  <span className="cap note">{h.note}</span>
                                  {!synced && (
                                    <span className="row-tools">
                                      <button className="btn btn-quiet sm" onClick={() => setEditing(h.id)}>Edit</button>
                                      <ConfirmButton className="btn btn-quiet sm" title={`Delete this ${h.symbol} lot?`} body={`${shares(h.shares)} shares at ${usd(h.cost_basis)} will be removed from ${portfolio.name}.`} action="Delete lot" onConfirm={() => remove(h)}>Delete</ConfirmButton>
                                    </span>
                                  )}
                                </div>
                              )}
                            </li>
                          ))}
                        </ul>
                      </Reveal>
                    </td>
                  </tr>
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
