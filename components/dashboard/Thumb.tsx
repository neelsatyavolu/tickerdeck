import type { Panel } from "@/lib/dashboard/schema";
import { rows } from "@/lib/dashboard/tidy";

const W = 72;
const H = 48;
const EDGE = 6;
const GAP = 2;
/** More rows than this would be too thin to see. */
const MAX_ROWS = 6;
const CHARTS = new Set(["price", "compare", "forecast", "heatmap"]);

/** A small drawing of a dashboard's panels, laid out as the real grid lays them out. Charts are the darker blocks. */
export function Thumb({ panels }: { panels: Pick<Panel, "type" | "width">[] }) {
  const laid = rows(panels).slice(0, MAX_ROWS);
  const weights = laid.map((r) => (r.some((p) => CHARTS.has(p.type)) ? 2 : 1));
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  const usable = H - EDGE * 2 - GAP * (laid.length - 1);
  return (
    <svg className="thumb" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      {laid.flatMap((row, r) => {
        const y = EDGE + weights.slice(0, r).reduce((a, w) => a + (w / total) * usable + GAP, 0);
        const height = (weights[r] / total) * usable;
        const unit = (W - EDGE * 2 + GAP) / 12;
        return row.map((p, i) => {
          const before = row.slice(0, i).reduce((a, x) => a + x.width, 0);
          return <rect key={`${r}-${i}`} className={CHARTS.has(p.type) ? "hot" : undefined} x={EDGE + before * unit} y={y} width={p.width * unit - GAP} height={Math.max(1, height)} rx={1} />;
        });
      })}
    </svg>
  );
}
