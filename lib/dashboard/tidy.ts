import { PANEL_WIDTHS, type Panel, type PanelWidth } from "./schema";

const COLUMNS = 12;

/** Group panels into rows the way the grid will lay them out. */
export function rows<T extends { width: number }>(panels: T[]): T[][] {
  const out: T[][] = [];
  let row: T[] = [];
  let used = 0;
  for (const p of panels) {
    if (used + p.width > COLUMNS && row.length) {
      out.push(row);
      row = [];
      used = 0;
    }
    row.push(p);
    used += p.width;
  }
  if (row.length) out.push(row);
  return out;
}

/**
 * Widen panels as little as possible so a row fills all 12 columns. Panels
 * that start equal stay equal when they can. Otherwise ties go to widening
 * later panels (the reader's eye lands on the first ones). Returns null when
 * no combination of allowed widths fits.
 */
export function fillRow(widths: number[]): PanelWidth[] | null {
  if (widths.reduce((a, b) => a + b, 0) === COLUMNS) return widths as PanelWidth[];
  const even = PANEL_WIDTHS.find((w) => w * widths.length === COLUMNS);
  if (even && widths.every((w) => w === widths[0] && w <= even)) return widths.map(() => even);
  let best: { widths: PanelWidth[]; cost: number; lateBias: number } | null = null;
  const choose = (i: number, acc: PanelWidth[], sum: number) => {
    if (sum > COLUMNS) return;
    if (i === widths.length) {
      if (sum !== COLUMNS) return;
      const cost = acc.reduce((c, w, k) => c + (w - widths[k]), 0);
      const lateBias = acc.reduce((c, w, k) => c + (w - widths[k]) * k, 0);
      if (!best || cost < best.cost || (cost === best.cost && lateBias > best.lateBias)) best = { widths: [...acc], cost, lateBias };
      return;
    }
    for (const w of PANEL_WIDTHS) if (w >= widths[i]) choose(i + 1, [...acc, w], sum + w);
  };
  choose(0, [], 0);
  return best ? (best as { widths: PanelWidth[] }).widths : null;
}

/** The first panel of the row that holds `id`. */
export function rowStart(panels: Panel[], id: string | null): string | undefined {
  return rows(panels).find((row) => row.some((p) => p.id === id))?.[0].id;
}

/** Make every row span the full width, without reordering anything. */
export function tidyLayout(panels: Panel[]): Panel[] {
  return rows(panels).flatMap((row) => {
    const widths = fillRow(row.map((p) => p.width));
    return widths ? row.map((p, i) => ({ ...p, width: widths[i] })) : row;
  });
}

/**
 * grid-template-rows for the dashboard grid: rows holding a price chart share
 * whatever height the screen has left, the rest keep their natural height.
 */
export function rowTemplate(panels: Panel[]): string {
  return rows(panels).map((row) => (row.some((p) => p.type === "price") ? "minmax(min-content, 1fr)" : "auto")).join(" ");
}

export function isTidy(panels: Panel[]): boolean {
  return rows(panels).every((row) => row.reduce((a, p) => a + p.width, 0) === COLUMNS);
}
