"use client";

import { useState } from "react";
import { api } from "@/lib/client/api";
import { importHoldings } from "@/lib/client/portfolios";
import { shares, usd } from "@/lib/format";
import type { QuoteSnapshot } from "@/lib/market/types";
import { importCsv, type ImportResult } from "@/lib/portfolio/importCsv";
import { PORTFOLIO_KINDS, type PortfolioKind } from "@/lib/portfolio/types";
import { usePortfolios } from "./Portfolios";
import { Working } from "./Icon";
import { KIND_LABEL } from "./PortfolioForm";
import { ErrorText, Select } from "./ui";

type Props = {
  /** Import into this portfolio; omit to create a new one. */
  portfolioId?: string;
  onDone: (portfolioId: string) => void;
  onCancel: () => void;
};

const PREVIEW_ROWS = 50;

/** Symbols the quote service doesn't recognise get skipped instead of saved as unpriceable rows. */
async function dropUnpriced(result: ImportResult): Promise<ImportResult> {
  const symbols = [...new Set(result.holdings.map((h) => h.symbol))];
  const priced = new Set<string>();
  for (let i = 0; i < symbols.length; i += 50) {
    const batch = symbols.slice(i, i + 50);
    const { quotes } = await api<{ quotes: QuoteSnapshot[] }>(`/api/market/quotes?symbols=${encodeURIComponent(batch.join(","))}`);
    quotes.forEach((q) => priced.add(q.symbol));
  }
  const unpriced = result.holdings.filter((h) => !priced.has(h.symbol));
  return {
    ...result,
    holdings: result.holdings.filter((h) => priced.has(h.symbol)),
    skipped: [...result.skipped, ...[...new Set(unpriced.map((h) => h.symbol))].map((symbol) => ({ line: 0, symbol, reason: "No US price found" }))],
  };
}

function defaultName(fileName: string, format: ImportResult["format"]): string {
  const base = fileName.replace(/\.csv$/i, "").trim();
  if (!base || /^quotes( \(\d+\))?$/i.test(base)) return format === "yahoo" ? "Imported from Yahoo" : "Imported portfolio";
  return base.slice(0, 80);
}

export function ImportCsv({ portfolioId, onDone, onCancel }: Props) {
  const { mutate } = usePortfolios();
  const [result, setResult] = useState<ImportResult | null>(null);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<PortfolioKind>("holdings");
  const [busy, setBusy] = useState<"reading" | "importing" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setResult(null);
    if (file.size > 2_000_000) return setError("That file is over 2 MB. Export a single portfolio instead.");
    setBusy("reading");
    try {
      const parsed = importCsv(await file.text());
      const checked = await dropUnpriced(parsed);
      setResult(checked);
      setName(defaultName(file.name, parsed.format));
      setKind(checked.holdings.length > 0 && checked.holdings.every((h) => h.shares === 0) ? "watchlist" : "holdings");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't read that file.");
    } finally {
      setBusy(null);
    }
  };

  const submit = async () => {
    if (!result?.holdings.length) return;
    setBusy("importing");
    setError(null);
    try {
      const target = portfolioId ? { portfolioId } : { portfolio: { name: name.trim() || "Imported portfolio", kind } };
      const { id } = await mutate(() => importHoldings(target, result.holdings));
      onDone(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed.");
    } finally {
      setBusy(null);
    }
  };

  const symbolCount = result ? new Set(result.holdings.map((h) => h.symbol)).size : 0;

  return (
    <div className="card stack">
      <div>
        <h2 className="card-title">Import from CSV</h2>
        <p className="measure" style={{ marginTop: 4 }}>
          In Yahoo Finance, open a portfolio and choose <strong>Export</strong> to download <span className="code">quotes.csv</span>. Broker files with symbol, quantity, cost and date columns work too.
        </p>
      </div>
      <label className="field" style={{ maxWidth: 420 }}>
        <span className="field-label">CSV file</span>
        <input className="input" type="file" accept=".csv,text/csv" onChange={(e) => onFile(e.target.files?.[0])} disabled={busy !== null} />
      </label>
      {busy === "reading" && <div role="status"><Working>Reading and checking prices</Working></div>}

      {result && (
        <>
          <p>
            <span className="name">{result.holdings.length} lot{result.holdings.length === 1 ? "" : "s"} across {symbolCount} symbol{symbolCount === 1 ? "" : "s"}</span>{" "}
            <span className="cap">from a {result.format === "yahoo" ? "Yahoo Finance export" : "generic CSV"}{result.skipped.length > 0 && `, ${result.skipped.length} skipped`}</span>
          </p>

          {result.holdings.length > 0 && (
            <div className="table-wrap" style={{ maxHeight: 320, overflowY: "auto" }}>
              <table className="data pin">
                <thead>
                  <tr>
                    <th scope="col">Symbol</th>
                    <th scope="col">Shares</th>
                    <th scope="col">Cost / share</th>
                    <th scope="col">Bought</th>
                    <th scope="col" className="left">Note</th>
                  </tr>
                </thead>
                <tbody>
                  {result.holdings.slice(0, PREVIEW_ROWS).map((h, i) => (
                    <tr key={i}>
                      <td>{h.symbol}</td>
                      <td>{shares(h.shares)}</td>
                      <td>{h.cost_basis ? usd(h.cost_basis) : "—"}</td>
                      <td>{h.bought_at ?? "—"}</td>
                      <td className="left subname">{h.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {result.holdings.length > PREVIEW_ROWS && <p className="cap" style={{ padding: 12 }}>And {result.holdings.length - PREVIEW_ROWS} more</p>}
            </div>
          )}

          {result.skipped.length > 0 && (
            <details>
              <summary className="cap" style={{ cursor: "pointer" }}>Skipped rows ({result.skipped.length})</summary>
              <ul className="cap mt-8">
                {result.skipped.map((s, i) => (
                  <li key={i}>{s.line ? `Line ${s.line}: ` : ""}{s.symbol || "(blank)"}, {s.reason}</li>
                ))}
              </ul>
            </details>
          )}

          {!portfolioId && result.holdings.length > 0 && (
            <div className="form-grid">
              <label className="field wide">
                <span className="field-label">New portfolio name</span>
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
              </label>
              <label className="field">
                <span className="field-label">Type</span>
                <Select value={kind} onChange={(e) => setKind(e.target.value as PortfolioKind)}>
                  {PORTFOLIO_KINDS.filter((k) => k !== "paper").map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
                </Select>
              </label>
            </div>
          )}

        </>
      )}
      <div className="row">
        {result && (
          <button className="btn btn-primary" onClick={submit} disabled={busy !== null || result.holdings.length === 0}>
            {busy === "importing" ? "Importing" : `Import ${result.holdings.length} lot${result.holdings.length === 1 ? "" : "s"}`}
          </button>
        )}
        <button className="btn btn-secondary" onClick={onCancel}>Cancel</button>
      </div>
      <ErrorText error={error} />
    </div>
  );
}
