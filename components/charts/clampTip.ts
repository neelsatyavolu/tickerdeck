/** Keeps a tooltip of about `half` × 2 pixels inside a chart `width` wide. */
export function clampTip(x: number, width: number, half: number): number {
  return Math.min(Math.max(x, half), Math.max(half, width - half));
}
