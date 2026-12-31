---
version: 1
name: tickerquill
description: |
  The visual language of tickerquill. It is Ledger v4 with the choices below.
  Tokens live in app/styles/tokens.css; this file says how to use them.
---

# tickerquill

A page of figures you can read at a glance. Prices, gains and dates line up
down one edge, and everything around them stays quiet.

## Identity

- **Seen first:** one figure per page. What your money is worth, a price, a
  portfolio's value. Everything else is a row or a caption.
- **Mark:** a price line ending in a blue dot. The line is ink, the dot is the accent.
- **Motif:** the figure column, with tabular figures and hairlines between rows.
- **Signature movement:** the mark's line is written (`Working` in
  `components/Icon.tsx`) while real work runs: an AI answer, insights, a sync.
  It is the only thing that loops.
- **An entry opens where it sits.** A holding unfolds into its lots, forms
  unfold in place, a panel's editor opens above its row.
- **Layouts are drawn, not described.** A dashboard is shown by a small drawing
  of its own panels (`Thumb`).

## Files

| File in `app/styles` | Holds |
|---|---|
| `tokens.css` | Colors per theme, radii, durations, the spring |
| `base.css` | Type, page frame, rows, cards, sections |
| `controls.css` | Buttons, fields, segments, menus, dialogs |
| `data.css` | Tables, charts, dashboards, display mode |
| `pages.css` | What only one page uses |
| `motion.css` | Keyframes and page transitions |

Scripted movement is in `components/motion.tsx`: `useGlide` (highlights),
`useShuffle` (lists and panels), `Reveal` (unfolding), `Steady` (a height that
eases), `Roll` (figures), `useMorph` (chart lines).

## Color

- The primary button is ink. There is no blue button.
- Blue is for links, focus and selection, switches that are on, and the one
  active series in a chart (with its forecast range, the same blue thinned out).
- `--ok` and `--danger` mean up and down, or good and bad. They color text and
  sparklines and never fill a surface. The heatmap is the exception: its cells
  are the chart.
- `--series-1` to `--series-8` are for charts with several series, on the marks only.
- Themes: System, Ink, Paper, Graphite, Salmon, Night. Each sets the same
  tokens, so components never name a theme. `light-dark()` is not used, because
  old tablets run display mode.

## Type

- Geist for everything. Geist Mono only for text people copy letter by letter: IDs, codes, file names.
- Sentence case. Nothing under 13px. Tabular figures for every number.
- Titles 30px (26 on a phone), sections 20, card titles 15, the main figure 40.

## Layout

- The page is a tool: up to 1440px wide, 24px gutter, 16px at 760px and below.
- 48px between sections. Space first, then a plane, then a hairline.
- Cards are `--plane` with no border, radius 16, and never sit in a card. Inside one, use `--tint`.
- Columns side by side end near each other. Cap a list before it leaves a hole beside it.
- On a phone a table becomes entries with labelled figures (`table.reflow`). Nothing is hidden.
- Touch targets are at least 44px.

## States

- Loading: still blocks in the shape of what is coming (`PageGate`).
- Empty: one or two sentences and the button that fixes it.
- Errors: what happened, next to what caused it.
- Deleting asks first in a dialog that names the thing (`ConfirmButton`).

## Motion

- One spring, 420ms, for anything that travels or changes size. Closing takes
  220ms, color 150ms.
- Page change: the old page leaves in 100ms, then the new one arrives from its own side. The top bar stays still.
- Tabs and lists that replace each other (`Dissolve`): the old content fades in 160ms, the new one eases in over 340ms, and nothing moves.
- A chart line moves to its new values. It is never redrawn.
- If a switch changes a block's height, wrap the block in `Steady` so the page below slides.
- Everything can be interrupted, and Reduce Motion shows the final state at once.

## Email and share image

Mail clients ignore tokens, so `lib/mail/template.ts` holds the Ink values
flattened to solid colors. `app/opengraph-image.png` is 1200×630, drawn in Ink.
