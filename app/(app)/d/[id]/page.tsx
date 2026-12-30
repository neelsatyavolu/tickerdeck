"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAssistant } from "@/components/Assistant";
import { PanelEditor } from "@/components/dashboard/PanelEditor";
import { PanelView } from "@/components/dashboard/PanelViews";
import { useFillScreen } from "@/components/dashboard/useFillScreen";
import { useDashboards } from "@/components/Dashboards";
import { useLivePrices } from "@/components/LivePrices";
import { PageGate } from "@/components/PageGate";
import { Icon } from "@/components/Icon";
import { Reveal, canAnimate, useShuffle } from "@/components/motion";
import { ConfirmButton, ErrorText } from "@/components/ui";
import { useWakeLock, type WakeState } from "@/components/useWakeLock";
import { ENHANCE_PROMPT } from "@/lib/dashboard/aiPanels";
import { PANEL_META, PANEL_WIDTHS, type Panel } from "@/lib/dashboard/schema";
import { isTidy, rowStart, rowTemplate, tidyLayout } from "@/lib/dashboard/tidy";
import { moveItem } from "@/lib/reorder";

const WAKE_NOTE: Record<WakeState, string> = {
  off: "",
  pending: "",
  held: "Screen stays awake",
  unsupported: "This browser can't keep the screen awake. Turn off auto-lock on the device.",
  refused: "The device won't keep the screen awake right now. Check battery saver or auto-lock.",
};

/** The editor opens above the row, which can be past the top of the window. */
const showEditor = (el: HTMLDivElement | null) => el?.scrollIntoView({ block: "nearest", behavior: canAnimate() ? "smooth" : "auto" });

export default function DashboardPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { dashboards, loading, update, remove, markUsed } = useDashboards();
  const { ask } = useAssistant();
  const dashboard = dashboards.find((d) => d.id === id);
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editingPanel, setEditingPanel] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [dropOn, setDropOn] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const wall = useRef<HTMLDivElement>(null);
  const grid = useFillScreen<HTMLDivElement>();
  // Display mode lives in the URL, so a bookmark or home-screen icon on a
  // spare tablet opens straight into it.
  // It waits for panels and steps aside while editing, so it never covers the editor.
  const display = useSearchParams().get("display") === "1" && !editing && (dashboard?.panels.length ?? 0) > 0;
  const wake = useWakeLock(display);

  const setDisplay = useCallback((on: boolean) => {
    window.history.replaceState(null, "", on ? `${window.location.pathname}?display=1` : window.location.pathname);
  }, []);
  const exitDisplay = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => { /* already leaving full screen */ });
    setDisplay(false);
  }, [setDisplay]);

  useEffect(() => {
    if (!display) return;
    // The browser handles Esc itself in full screen; leaving it ends display mode too.
    const onFullscreen = () => { if (!document.fullscreenElement) setDisplay(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") exitDisplay(); };
    document.addEventListener("fullscreenchange", onFullscreen);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreen);
      document.removeEventListener("keydown", onKey);
    };
  }, [display, setDisplay, exitDisplay]);

  // Opening a dashboard makes it the target for one-click "Add to dashboard".
  const exists = Boolean(dashboard);
  useEffect(() => {
    if (exists) markUsed(id);
  }, [exists, id, markUsed]);

  const enterDisplay = () => {
    setDisplay(true);
    // Full screen is a bonus: where a browser lacks or blocks it (iPhone), the
    // display still covers the whole window.
    wall.current?.requestFullscreen?.().catch(() => {});
  };

  const symbols = useMemo(() => [...new Set(dashboard?.panels.flatMap((p) => p.symbols) ?? [])], [dashboard]);
  const { prices, checked } = useLivePrices(symbols);
  const steps = [
    { label: "Dashboard", done: !loading },
    { label: "Live prices", done: !loading && symbols.every((s) => prices[s] || checked[s]) },
  ];

  const boardRef = useShuffle<HTMLDivElement>((dashboard?.panels ?? []).map((p) => `${p.id}:${p.width}`).join("|") + (editingPanel ?? ""));
  const setGrid = useCallback((el: HTMLDivElement | null) => {
    boardRef.current = el;
    return grid(el);
  }, [boardRef, grid]);

  if (!loading && !dashboard) {
    return (
      <div className="empty">
        <h1 className="title" style={{ marginBottom: 12 }}>Dashboard not found</h1>
        <p>This dashboard doesn&apos;t exist or was deleted.</p>
        <Link className="btn btn-primary" href="/d">All dashboards</Link>
      </div>
    );
  }

  const panels = dashboard?.panels ?? [];
  const edited = panels.find((p) => p.id === editingPanel);
  const editorAt = rowStart(panels, editingPanel);
  const save = async (next: Panel[]) => {
    if (!dashboard) return;
    setError(null);
    try {
      await update(dashboard.id, { panels: next });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the dashboard.");
    }
  };
  const indexOf = (pid: string) => panels.findIndex((p) => p.id === pid);
  const resize = (p: Panel, dir: 1 | -1) => {
    const i = PANEL_WIDTHS.indexOf(p.width);
    const w = PANEL_WIDTHS[Math.max(0, Math.min(PANEL_WIDTHS.length - 1, i + dir))];
    save(panels.map((x) => (x.id === p.id ? { ...x, width: w } : x)));
  };

  const onDelete = async () => {
    if (!dashboard) return;
    try {
      await remove(dashboard.id);
      router.push("/d");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't delete.");
    }
  };

  const onRename = async () => {
    if (!dashboard || renaming === null) return;
    const name = renaming.trim();
    setRenaming(null);
    if (name && name !== dashboard.name) {
      try {
        await update(dashboard.id, { name });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Couldn't rename.");
      }
    }
  };

  const startAdding = () => { setAdding(true); setEditing(true); };
  const finish = () => { setEditing(false); setAdding(false); setEditingPanel(null); };

  return (
    <PageGate key={id} title={dashboard?.name ?? "dashboard"} steps={steps} shape="cards">
      <div className="page-head">
        <div>
          {renaming !== null ? (
            <form onSubmit={(e) => { e.preventDefault(); onRename(); }}>
              <input className="input rename" value={renaming} maxLength={80} autoFocus onChange={(e) => setRenaming(e.target.value)} onBlur={onRename} aria-label="Dashboard name" />
            </form>
          ) : (
            <h1 className="title">{dashboard?.name}</h1>
          )}
          <p className="cap"><Link className="link" href="/d" transitionTypes={["back"]}>All dashboards</Link></p>
        </div>
        {editing ? (
          <div className="row" role="toolbar" aria-label="Edit dashboard">
            <ConfirmButton title={`Delete ${dashboard?.name}?`} body="The dashboard and its panels will be deleted. Your portfolios and watchlists stay." action="Delete dashboard" onConfirm={onDelete}>Delete</ConfirmButton>
            <button className="btn btn-quiet" onClick={() => setRenaming(dashboard?.name ?? "")}>Rename</button>
            {!edited && !isTidy(panels) && <button className="btn btn-quiet" onClick={() => save(tidyLayout(panels))} title="Resize panels so every row fills the width">Tidy layout</button>}
            {!adding && <button className="btn btn-secondary" onClick={() => setAdding(true)}><Icon name="plus" />Add panel</button>}
            <button className="btn btn-primary" onClick={finish}>Done</button>
          </div>
        ) : (
          <div className="row">
            {panels.length > 0 && <button className="btn btn-quiet" onClick={enterDisplay} title="Fill the screen with this dashboard and keep the screen awake">Display mode</button>}
            {panels.length > 0 && <button className="btn btn-quiet" onClick={() => ask(ENHANCE_PROMPT, { dashboardId: id })} title="Ask the assistant to add news, fundamentals and more to this dashboard">Enhance with AI</button>}
            {panels.length > 0 && <button className="btn btn-secondary" onClick={() => setEditing(true)}>Edit</button>}
            {panels.length > 0 && <button className="btn btn-primary" onClick={startAdding}><Icon name="plus" />Add panel</button>}
          </div>
        )}
      </div>
      <Reveal open={editing && panels.length > 0}>
        <p className="cap mt-8">Drag panels, or use the arrows to move them and − + to resize. Changes save as you make them.</p>
      </Reveal>
      <ErrorText error={error} />

      <Reveal open={adding}>
        <div className="mt-24">
          <PanelEditor onCancel={() => setAdding(false)} onSave={async (p) => { await save([...panels, p]); setAdding(false); }} />
        </div>
      </Reveal>

      {panels.length === 0 ? (
        !adding && (
          <div className="empty">
            <p>Nothing here yet. Add a panel, or ask the assistant for something like “a chart comparing NVDA, AMD and AVGO over a year”.</p>
            <div className="row">
              <button className="btn btn-primary" onClick={startAdding}>Add panel</button>
              <button className="btn btn-secondary" onClick={() => ask("Build me a useful starting dashboard from my holdings and watchlist.", { dashboardId: id })}>Ask AI to build it</button>
            </div>
          </div>
        )
      ) : (
        <div ref={wall} className="dash-wall" data-display={display}>
          {display && (
            <div className="dash-wall-head">
              <span className="card-title">{dashboard?.name}</span>
              <span className="cap grow">{WAKE_NOTE[wake]}</span>
              <button className="btn btn-quiet" onClick={exitDisplay}>Exit display mode</button>
            </div>
          )}
          <div ref={setGrid} className="dash-grid cascade" style={editingPanel === null ? ({ "--rows": rowTemplate(panels) } as React.CSSProperties) : undefined}>
            {panels.map((p, i) => (
              <Fragment key={p.id}>
                {/* The editor opens above the panel's row, so the row stays whole and the panel stays in view. */}
                {edited && editorAt === p.id && (
                  <div key={`${edited.id}-editor`} data-key={`${edited.id}-editor`} ref={showEditor} className="dash-panel editor span-12">
                    <PanelEditor initial={edited} onCancel={() => setEditingPanel(null)} onSave={async (np) => { await save(panels.map((x) => (x.id === edited.id ? np : x))); setEditingPanel(null); }} />
                  </div>
                )}
                <section
                  data-key={p.id}
                  className={`dash-panel span-${p.width}`}
                  aria-label={p.title ?? PANEL_META[p.type].label}
                  draggable={editing && !edited}
                  data-editing={editing}
                  data-open={editingPanel === p.id}
                  data-dragging={dragging === p.id}
                  data-drop={dropOn === p.id && dragging !== p.id}
                  onDragStart={(e) => { setDragging(p.id); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", p.id); }}
                  onDragOver={(e) => { if (dragging) { e.preventDefault(); setDropOn(p.id); } }}
                  onDrop={(e) => { e.preventDefault(); if (dragging && dragging !== p.id) save(moveItem(panels, indexOf(dragging), i)); setDragging(null); setDropOn(null); }}
                  onDragEnd={() => { setDragging(null); setDropOn(null); }}
                >
                  <div className="dash-panel-head">
                    {editing && <span className="grip" title="Drag to move" aria-hidden="true"><Icon name="grip" /></span>}
                    <h2 className="card-title">{p.title ?? `${PANEL_META[p.type].label}${p.symbols.length && p.symbols.length <= 3 ? `, ${p.symbols.join(", ")}` : ""}`}</h2>
                    {editing && (
                      <span className="panel-tools" inert={edited !== undefined}>
                        <button className="btn btn-icon sm" onClick={() => save(moveItem(panels, i, i - 1))} disabled={i === 0} aria-label="Move panel earlier" title="Move earlier"><Icon name="left" /></button>
                        <button className="btn btn-icon sm" onClick={() => save(moveItem(panels, i, i + 1))} disabled={i === panels.length - 1} aria-label="Move panel later" title="Move later"><Icon name="forward" /></button>
                        <button className="btn btn-icon sm" onClick={() => resize(p, -1)} disabled={p.width === PANEL_WIDTHS[0]} aria-label="Narrower" title="Narrower"><Icon name="minus" /></button>
                        <button className="btn btn-icon sm" onClick={() => resize(p, 1)} disabled={p.width === 12} aria-label="Wider" title="Wider"><Icon name="plus" /></button>
                        <button className="btn btn-quiet sm" onClick={() => setEditingPanel(p.id)}>Edit</button>
                        <button className="btn btn-icon sm" onClick={() => save(panels.filter((x) => x.id !== p.id))} aria-label="Remove panel" title="Remove panel"><Icon name="close" /></button>
                      </span>
                    )}
                  </div>
                  <PanelView panel={p} />
                </section>
              </Fragment>
            ))}
          </div>
        </div>
      )}
    </PageGate>
  );
}
