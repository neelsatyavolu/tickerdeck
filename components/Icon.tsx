/** One outline set, drawn on a 16px grid in the text color. */
const PATHS = {
  search: "M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10ZM10.7 10.7 14 14",
  down: "m4 6.25 4 4 4-4",
  right: "m6 4 4 4-4 4",
  back: "m10 4-4 4 4 4",
  up: "M8 13V3M4 7l4-4 4 4",
  drop: "M8 3v10M4 9l4 4 4-4",
  left: "M13 8H3M7 4 3 8l4 4",
  forward: "M3 8h10M9 4l4 4-4 4",
  out: "M6 3.5h6.5V10M12.5 3.5 4 12",
  plus: "M8 3v10M3 8h10",
  minus: "M3 8h10",
  close: "m4 4 8 8M12 4l-8 8",
  check: "m3.5 8.5 3 3 6-7",
  grip: "M6 4h.01M10 4h.01M6 8h.01M10 8h.01M6 12h.01M10 12h.01",
  expand: "M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5l-4.5 4.5M2.5 13.5 7 9",
  shrink: "M13 7H9V3M3 9h4v4M9 7l4.5-4.5M7 9l-4.5 4.5",
  image: "M3.5 2.5h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-9a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1ZM2.5 11l3-3 2.5 2.5 2-2 3.5 3.5M10.25 5.75h.01",
  settings: "M2 4.5h6M12 4.5h2M2 11.5h2M8 11.5h6M10 6.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM6 13.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 16 16" aria-hidden="true">
      <path d={PATHS[name]} strokeWidth={name === "grip" ? 2 : undefined} />
    </svg>
  );
}

const LINE = "M3 18.5 9 12l4 3 7-8.5";

/** The mark: a price line ending in the point of the pen that draws it. */
export function Mark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none">
      <path d={LINE} stroke="currentColor" strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={20} cy={6.5} r={2.75} fill="var(--accent)" />
    </svg>
  );
}

/** Shown only while real work runs: the mark's line being written. */
export function Working({ children }: { children: React.ReactNode }) {
  return (
    <span className="working">
      <svg className="quill" viewBox="0 0 26 16" aria-hidden="true">
        <path pathLength={1} d="M2 13 9 6.5l5 3.5 10-8" />
      </svg>
      {children}
    </span>
  );
}
