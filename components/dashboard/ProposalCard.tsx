"use client";

import Link from "next/link";
import { useState } from "react";
import { useDashboards } from "@/components/Dashboards";
import { diffLayouts, type Proposal } from "@/lib/dashboard/aiPanels";
import { PANEL_META, type Panel } from "@/lib/dashboard/schema";
import { DashboardPicker } from "./AddToDashboard";

type Applied = { id: string; undo: { name: string; panels: Panel[] } | null };

/**
 * Panels or a layout edit the assistant proposed. One click applies it to the
 * open dashboard (or the last one used); Undo puts the old layout back.
 */
export function ProposalCard({ proposal, defaultDashboardId }: { proposal: Proposal; defaultDashboardId?: string }) {
  const { dashboards, update, create, lastUsedId, markUsed } = useDashboards();
  const [chosen, setChosen] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [applied, setApplied] = useState<Applied | null>(null);
  const [error, setError] = useState<string | null>(null);

  const targetId = chosen ?? defaultDashboardId ?? lastUsedId;
  const target = dashboards.find((d) => d.id === targetId) ?? null;
  const count = proposal.panels.length;
  const diff = proposal.kind === "replace" && target ? diffLayouts(target.panels, proposal.panels) : null;

  const apply = async () => {
    setBusy(true);
    setError(null);
    try {
      if (!target) {
        const id = await create(proposal.kind === "replace" && proposal.name ? proposal.name : "AI dashboard", proposal.panels);
        markUsed(id);
        setApplied({ id, undo: null });
      } else {
        const undo = { name: target.name, panels: target.panels };
        if (proposal.kind === "replace") await update(target.id, { panels: proposal.panels, ...(proposal.name ? { name: proposal.name } : {}) });
        else await update(target.id, { panels: [...target.panels, ...proposal.panels] });
        markUsed(target.id);
        setApplied({ id: target.id, undo });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't apply that.");
    } finally {
      setBusy(false);
    }
  };

  const undo = async () => {
    if (!applied?.undo) return;
    setBusy(true);
    try {
      await update(applied.id, applied.undo);
      setApplied(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't undo.");
    } finally {
      setBusy(false);
    }
  };

  const summary =
    proposal.kind === "replace"
      ? diff
        ? [diff.added && `+${diff.added} added`, diff.removed && `−${diff.removed} removed`, diff.changed && `${diff.changed} changed`, diff.moved && "reordered"].filter(Boolean).join(", ") || "no changes"
        : `${count} panels`
      : `${count} new panel${count === 1 ? "" : "s"}`;

  const actionLabel = !target
    ? `Create dashboard with ${count} panel${count === 1 ? "" : "s"}`
    : proposal.kind === "replace"
      ? `Apply to ${target.name}`
      : `Add to ${target.name}`;

  return (
    <div className="panel-proposal card">
      <div className="spread">
        <span className="card-title">{proposal.kind === "replace" ? "Layout edit" : "Proposed panels"}</span>
        <span className="cap">{summary}</span>
      </div>
      <ul>
        {proposal.panels.slice(0, 12).map((p) => (
          <li key={p.id}>
            <span className="name">{p.title ?? PANEL_META[p.type].label}</span>{" "}
            <span className="cap">{PANEL_META[p.type].label}{p.symbols.length ? `, ${p.symbols.slice(0, 6).join(", ")}${p.symbols.length > 6 ? " and more" : ""}` : ""}</span>
          </li>
        ))}
      </ul>
      {proposal.rejected.length > 0 && <p className="cap">Skipped: {proposal.rejected.join("; ")}</p>}

      {applied ? (
        <div className="row" role="status">
          <span className="status"><span className="dot ok" />Done.</span>
          {applied.id !== defaultDashboardId && <Link href={`/d/${applied.id}`} className="link">Open dashboard</Link>}
          {applied.undo && <button className="btn btn-quiet" onClick={undo} disabled={busy}>Undo</button>}
        </div>
      ) : count > 0 ? (
        <div className="row">
          <button className="btn btn-primary" onClick={apply} disabled={busy}>
            {busy ? "Applying" : actionLabel}
          </button>
          {dashboards.length > 0 && !picking && (
            <button className="btn btn-quiet" onClick={() => setPicking(true)}>{target ? "Change" : "Pick a dashboard"}</button>
          )}
          {picking && <DashboardPicker value={targetId} onChange={(id) => { setChosen(id); setPicking(false); }} />}
        </div>
      ) : null}
      {error && <div className="error">{error}</div>}
    </div>
  );
}
