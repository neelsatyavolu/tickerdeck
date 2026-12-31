"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { Sparkline } from "@/components/charts/Sparkline";
import { Dissolve } from "@/components/Dissolve";
import { useLivePrices } from "@/components/LivePrices";
import { PageGate } from "@/components/PageGate";
import { SymbolSearch } from "@/components/SymbolSearch";
import { FundamentalsTable } from "@/components/FundamentalsTable";
import { Icon } from "@/components/Icon";
import { Steady, useGlide, useShuffle } from "@/components/motion";
import { ConfirmButton, ErrorText, Seg } from "@/components/ui";
import { useOverviews } from "@/components/useOverviews";
import { useWatchlist } from "@/components/Watchlist";
import { prefetchStock } from "@/lib/client/prefetch";
import { useExtended } from "@/components/useExtended";
import { pct, priceOf, tone } from "@/lib/format";
import { yahooUrl } from "@/lib/links";
import { INDEXES } from "@/lib/market/indexes";
import { moveItem } from "@/lib/reorder";
import type { Overview } from "@/lib/market/overview";

type SortKey = "custom" | "symbol" | "price" | "day" | "r1m" | "r3m" | "ytd" | "r1y" | "range";
type Row = {
  symbol: string;
  name: string | null;
  price: number | null;
  day: number | null;
  r1m: number | null;
  r3m: number | null;
  ytd: number | null;
  r1y: number | null;
  range: number | null; // 0 = at 52-week low, 1 = at the high
  overview: Overview | null;
};

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: "price", label: "Price" },
  { key: "day", label: "Today" },
  { key: "r1m", label: "1M" },
  { key: "r3m", label: "3M" },
  { key: "ytd", label: "YTD" },
  { key: "r1y", label: "1Y" },
  { key: "range", label: "52-week range" },
];

function RangeCell({ symbol, low, high, price }: { symbol: string; low: number | null; high: number | null; price: number | null }) {
  if (low === null || high === null || price === null || high <= low) return <span className="mute">—</span>;
  const at = Math.min(1, Math.max(0, (price - low) / (high - low)));
  return (
    <span className="range" title={`${priceOf(symbol, low)} – ${priceOf(symbol, high)}`}>
      <span className="cap">{priceOf(symbol, low, 0)}</span>
      <span className="range-track" aria-label={`${Math.round(at * 100)}% of the way from the 52-week low to the high`} role="img"><i style={{ left: `${at * 100}%` }} /></span>
      <span className="cap">{priceOf(symbol, high, 0)}</span>
    </span>
  );
}

const VIEWS = ["Performance", "Fundamentals"] as const;

function WatchlistView() {
  const { lists, primary, loading, error, add, remove, reorder, createList, renameList, deleteList } = useWatchlist();
  const params = useSearchParams();
  const router = useRouter();
  const active = lists.find((l) => l.id === params.get("list")) ?? primary;
  const items = useMemo(() => active?.items ?? [], [active]);
  const listId = active?.id;
  const [creating, setCreating] = useState<string | null>(null);
  const [savingList, setSavingList] = useState(false);
  const [view, setView] = useState<(typeof VIEWS)[number]>("Performance");
  const [renaming, setRenaming] = useState<string | null>(null);
  const symbols = useMemo(() => items.map((i) => i.symbol), [items]);
  const { prices, checked } = useLivePrices(symbols);
  const { map: overviews, ready: overviewsReady } = useOverviews(symbols);
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "custom", desc: false });
  const [dragging, setDragging] = useState<string | null>(null);
  const [dropAt, setDropAt] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const rows: Row[] = useMemo(
    () =>
      items.map((i) => {
        const live = prices[i.symbol];
        const o = overviews[i.symbol] ?? null;
        const price = live?.price ?? o?.spark.at(-1) ?? null;
        return {
          symbol: i.symbol,
          name: i.name,
          price,
          day: live && live.prevClose ? live.price / live.prevClose - 1 : null,
          r1m: o?.r1m ?? null,
          r3m: o?.r3m ?? null,
          ytd: o?.ytd ?? null,
          r1y: o?.r1y ?? null,
          range: o && price !== null && o.high52 !== null && o.low52 !== null && o.high52 > o.low52 ? (price - o.low52) / (o.high52 - o.low52) : null,
          overview: o,
        };
      }),
    [items, prices, overviews],
  );

  const sorted = useMemo(() => {
    const dir = sort.desc ? -1 : 1;
    const key = sort.key;
    if (key === "custom") return rows; // the saved order
    return [...rows].sort((a, b) => {
      if (key === "symbol") return dir * a.symbol.localeCompare(b.symbol);
      const x = a[key];
      const y = b[key];
      if (x === null) return 1; // blanks last either way
      if (y === null) return -1;
      return dir * (x - y);
    });
  }, [rows, sort]);

  const setSortKey = (key: SortKey) => setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: key !== "symbol" }));
  const sortHead = (key: SortKey, label: string) => (
    <button className="sort" onClick={() => setSortKey(key)}>{label}{sort.key === key && <Icon name={sort.desc ? "drop" : "up"} />}</button>
  );
  const ariaSort = (key: SortKey) => (sort.key === key ? (sort.desc ? "descending" : "ascending") : "none");

  const custom = sort.key === "custom";

  const move = async (from: number, to: number) => {
    if (from === to) return;
    setActionError(null);
    try {
      await reorder(moveItem(items.map((i) => i.symbol), from, to), listId);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Couldn't save the new order.");
    }
  };

  const endDrag = () => {
    setDragging(null);
    setDropAt(null);
  };

  const ext = useExtended(symbols, prices);

  const steps = [
    { label: "Watchlist", done: !loading },
    { label: "Live prices", done: !loading && symbols.every((s) => prices[s] || checked[s]) },
    { label: "Trends and returns", done: !loading && overviewsReady, blocking: false },
  ];

  const onCreateList = async () => {
    const name = creating?.trim();
    if (!name || savingList) return; // a second submit while the first is saving would create a twin
    setActionError(null);
    setSavingList(true);
    try {
      const id = await createList(name);
      setCreating(null);
      router.push(`/watchlist?list=${id}`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Couldn't create the list.");
    } finally {
      setSavingList(false);
    }
  };

  const onRenameList = async () => {
    const name = renaming?.trim();
    setRenaming(null);
    if (!active || !name || name === active.name) return;
    try {
      await renameList(active.id, name);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Couldn't rename the list.");
    }
  };

  const onDeleteList = async () => {
    if (!active || active.is_primary) return;
    try {
      await deleteList(active.id);
      router.push("/watchlist");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Couldn't delete the list.");
    }
  };

  const onAdd = async (symbol: string, name?: string) => {
    if (!symbol) return;
    setActionError(null);
    try {
      await add(symbol, name, listId);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Couldn't add that symbol.");
    }
  };

  const onRemove = async (symbol: string) => {
    setActionError(null);
    try {
      await remove(symbol, listId);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Couldn't remove that symbol.");
    }
  };

  const tabs = useGlide<HTMLElement>();
  const body = useShuffle<HTMLTableSectionElement>(sorted.map((r) => r.symbol).join(","));
  const missingIndexes = INDEXES.filter((i) => !items.some((w) => w.symbol === i.symbol));

  return (
    <PageGate title="watchlists" steps={steps}>
      <div className="page-head">
        <div>
          {renaming !== null && active ? (
            <form onSubmit={(e) => { e.preventDefault(); onRenameList(); }}>
              <input className="input rename" value={renaming} maxLength={60} autoFocus onChange={(e) => setRenaming(e.target.value)} onBlur={onRenameList} aria-label="List name" />
            </form>
          ) : (
            <h1 className="title">{active?.name ?? "Watchlist"}</h1>
          )}
          <p className="cap">{items.length} symbol{items.length === 1 ? "" : "s"}</p>
        </div>
        <div className="row">
          {active && !active.is_primary && renaming === null && (
            <>
              <ConfirmButton title={`Delete ${active.name}?`} body="The list goes away. The stocks stay in your other lists and portfolios." action="Delete this list" onConfirm={onDeleteList}>Delete list</ConfirmButton>
              <button className="btn btn-quiet" onClick={() => setRenaming(active.name)}>Rename</button>
            </>
          )}
          <SymbolSearch placeholder={`Add to ${active?.name ?? "watchlist"}`} onSelect={onAdd} width={280} />
        </div>
      </div>

      <div className="spread mt-24">
        <div className="row">
          <nav className="seg glide" aria-label="Watchlists" ref={tabs}>
            {lists.map((l) => (
              <Link key={l.id} href={l.is_primary ? "/watchlist" : `/watchlist?list=${l.id}`} aria-current={l.id === listId ? "page" : undefined} data-on={l.id === listId ? "" : undefined}>
                {l.name}<span className="count">{l.items.length}</span>
              </Link>
            ))}
          </nav>
          {creating === null ? (
            <button className="btn btn-quiet" onClick={() => setCreating("")}>+ New list</button>
          ) : (
            <form className="row" onSubmit={(e) => { e.preventDefault(); onCreateList(); }}>
              <input className="input" style={{ width: 180 }} placeholder="List name" value={creating} maxLength={60} autoFocus onChange={(e) => setCreating(e.target.value)} aria-label="New list name" />
              <button className="btn btn-secondary" disabled={!creating.trim() || savingList}>Create</button>
              <button type="button" className="btn btn-quiet" onClick={() => setCreating(null)}>Cancel</button>
            </form>
          )}
        </div>
        {items.length > 0 && <Seg label="Table view" value={view} options={VIEWS} onChange={setView} />}
      </div>
      <ErrorText error={error ?? actionError} />

      <Steady>
      {items.length === 0 ? (
        <div className="empty">
          <p style={{ marginBottom: 0 }}>Follow stocks, ETFs and funds without holding them. Add one with the box above, or press Watch on any stock page.</p>
        </div>
      ) : view === "Fundamentals" ? (
        <Dissolve className="mt-16" key="fundamentals">
          <FundamentalsTable symbols={items.map((i) => i.symbol)} />
        </Dissolve>
      ) : (
        <Dissolve className="table-wrap mt-16" key="performance">
          <table className="data reflow watch">
            <thead>
              <tr>
                <th scope="col" className="grip-cell"><span className="sr-only">Reorder</span></th>
                <th scope="col" className="left" aria-sort={ariaSort("symbol")}>{sortHead("symbol", "Symbol")}</th>
                <th scope="col" className="left"><span>3M trend</span></th>
                {COLUMNS.map((c) => <th key={c.key} scope="col" aria-sort={ariaSort(c.key)}>{sortHead(c.key, c.label)}</th>)}
                <th scope="col"><span className="sr-only">Arrange and remove</span></th>
              </tr>
            </thead>
            <tbody ref={body}>
              {sorted.map((r, i) => (
                <tr
                  key={r.symbol}
                  data-key={r.symbol}
                  draggable={custom}
                  onDragStart={(e) => {
                    setDragging(r.symbol);
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", r.symbol);
                  }}
                  onDragOver={(e) => {
                    if (!dragging) return;
                    e.preventDefault();
                    const rect = e.currentTarget.getBoundingClientRect();
                    setDropAt(e.clientY < rect.top + rect.height / 2 ? i : i + 1);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const from = items.findIndex((x) => x.symbol === dragging);
                    if (from !== -1 && dropAt !== null) move(from, dropAt > from ? dropAt - 1 : dropAt);
                    endDrag();
                  }}
                  onDragEnd={endDrag}
                  className={[dragging === r.symbol ? "row-dragging" : "", dropAt === i ? "drop-before" : "", dropAt === i + 1 && i === sorted.length - 1 ? "drop-after" : ""].join(" ")}
                >
                  <td className="grip-cell">{custom ? <span className="grip" title="Drag to reorder" aria-hidden="true"><Icon name="grip" /></span> : null}</td>
                  <td className="left lead-name">
                    <span className="symbol">
                      <Link className="name" href={`/s/${encodeURIComponent(r.symbol)}`} onMouseEnter={() => prefetchStock(r.symbol)}>{r.symbol}</Link>
                      <a href={yahooUrl(r.symbol)} target="_blank" rel="noopener noreferrer" className="out" aria-label={`${r.symbol} on Yahoo Finance`} title="Yahoo Finance"><Icon name="out" /></a>
                    </span>
                    {r.name && <div className="cap subname">{r.name}</div>}
                  </td>
                  <td className="left" data-label="3M trend">
                    <Sparkline values={r.overview?.spark ?? []} label={`${r.symbol} over 3 months: ${pct(r.r3m, 1)}`} />
                  </td>
                  <td className="lead-figure">
                    {priceOf(r.symbol, r.price)}
                    {ext[r.symbol] && (
                      <div className="cap" title={`${ext[r.symbol].session === "pre" ? "Pre-market" : "After hours"} ${ext[r.symbol].asOf}`}>
                        {ext[r.symbol].session === "pre" ? "Pre" : "After"} {priceOf(r.symbol, ext[r.symbol].price)} <span className={tone(ext[r.symbol].changePct)}>{pct(ext[r.symbol].changePct)}</span>
                      </div>
                    )}
                  </td>
                  <td className={tone(r.day)} data-label="Today">{pct(r.day)}</td>
                  <td className={tone(r.r1m)} data-label="1M">{pct(r.r1m, 1)}</td>
                  <td className={tone(r.r3m)} data-label="3M">{pct(r.r3m, 1)}</td>
                  <td className={tone(r.ytd)} data-label="YTD">{pct(r.ytd, 1)}</td>
                  <td className={tone(r.r1y)} data-label="1Y">{pct(r.r1y, 1)}</td>
                  <td className="range-cell"><RangeCell symbol={r.symbol} low={r.overview?.low52 ?? null} high={r.overview?.high52 ?? null} price={r.price} /></td>
                  <td className="tools-cell">
                    <span className="row-tools">
                      {custom && (
                        <>
                          <button className="btn btn-icon sm" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={`Move ${r.symbol} up`} title="Move up"><Icon name="up" /></button>
                          <button className="btn btn-icon sm" onClick={() => move(i, i + 1)} disabled={i === sorted.length - 1} aria-label={`Move ${r.symbol} down`} title="Move down"><Icon name="drop" /></button>
                        </>
                      )}
                      <button className="btn btn-icon sm" onClick={() => onRemove(r.symbol)} aria-label={`Stop watching ${r.symbol}`} title="Stop watching"><Icon name="close" /></button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Dissolve>
      )}
      {items.length > 0 && view === "Performance" && (
        <div className="spread mt-16">
          <p className="cap">Returns and the 52-week range come from daily closes. Today uses the live price.</p>
          {!custom && <button className="btn btn-secondary" onClick={() => setSort({ key: "custom", desc: false })}>My order</button>}
        </div>
      )}
      </Steady>
      {missingIndexes.length > 0 && (
        <div className="row mt-24" role="group" aria-label="Add a market index">
          {missingIndexes.map((i) => (
            <button key={i.symbol} className="chip" onClick={() => onAdd(i.symbol, i.name)}>+ {i.name}</button>
          ))}
        </div>
      )}
    </PageGate>
  );
}

export default function WatchlistPage() {
  return (
    <Suspense>
      <WatchlistView />
    </Suspense>
  );
}
