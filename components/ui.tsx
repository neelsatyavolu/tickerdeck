"use client";

import { useEffect, useRef, useState } from "react";
import { pct, points, signedUsd, timeAgo, tone } from "@/lib/format";
import { session } from "@/lib/marketHours";
import { Icon } from "./Icon";
import { useFeedStatus } from "./LivePrices";
import { useGlide } from "./motion";

/** A label with its figure. `lead` is the one the screen is about. */
export function Stat({ label, value, valueTone, sub, subTone, lead }: { label: string; value: React.ReactNode; valueTone?: string; sub?: React.ReactNode; subTone?: string; lead?: boolean }) {
  return (
    <div className={lead ? "stat lead" : "stat"}>
      <div className="cap">{label}</div>
      <div className={`${lead ? "figure" : "value"} ${valueTone ?? ""}`}>{value}</div>
      {sub !== undefined && <div className={`sub ${subTone ?? ""}`}>{sub}</div>}
    </div>
  );
}

/** "+$12.30 (+1.20%)" coloured by sign; the sign carries meaning without colour. */
export function Change({ amount, percent, money = true }: { amount?: number | null; percent?: number | null; money?: boolean }) {
  const basis = amount ?? percent;
  const signed = (n: number | null) => (money ? signedUsd(n) : n === null ? "—" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${points(Math.abs(n))}`);
  return (
    <span className={`num ${tone(basis)}`}>
      {amount !== undefined && signed(amount)}
      {amount !== undefined && percent !== undefined && " "}
      {percent !== undefined && (amount !== undefined ? `(${pct(percent)})` : pct(percent))}
    </span>
  );
}

/**
 * Feed status, tied to the market clock: "Live" only during the regular session.
 * Outside it, trades from pre-market or after hours don't count as live.
 */
export function FeedBadge() {
  const { status, lastTrade } = useFeedStatus();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);
  const s = session(new Date(now));
  const trading = status === "live";

  let text: string;
  let live = false;
  let title: string;
  if (s === "regular") {
    if (status === "offline") {
      text = "Updates every minute";
      title = "Live stream disconnected; prices refresh every minute.";
    } else if (trading) {
      text = "Live";
      live = true;
      title = lastTrade ? `Last trade ${timeAgo(lastTrade)}` : "Streaming trades";
    } else {
      text = status === "connecting" ? "Connecting" : "Market quiet";
      title = "Connected; no recent trades.";
    }
  } else if ((s === "pre" || s === "after") && trading) {
    text = s === "pre" ? "Pre-market" : "After hours";
    title = `Extended-hours trading${lastTrade ? `; last trade ${timeAgo(lastTrade)}` : ""}. Regular session is 9:30 AM–4:00 PM ET.`;
  } else {
    text = "Market closed";
    title = "Showing the last prices. Regular session is 9:30 AM–4:00 PM ET, Monday to Friday.";
  }

  return (
    <span className="status" title={title} aria-live="polite">
      <span className={`dot ${live ? "ok" : ""}`} />
      {text}
    </span>
  );
}

export function Seg<T extends string>({ value, options, onChange, label, format }: { value: T; options: readonly T[]; onChange: (v: T) => void; label: string; format?: (v: T) => string }) {
  const ref = useGlide<HTMLDivElement>();
  return (
    <div className="seg glide" role="group" aria-label={label} ref={ref}>
      {options.map((o) => (
        <button key={o} type="button" aria-pressed={o === value} data-on={o === value ? "" : undefined} onClick={() => onChange(o)}>
          {format ? format(o) : o}
        </button>
      ))}
    </div>
  );
}

/** One part of Settings: what it is on the left, its controls on the right. */
export function Setting({ title, about, first, children }: { title: string; about: string; first?: boolean; children: React.ReactNode }) {
  return (
    <section className="setting" style={first ? { marginTop: 32 } : undefined}>
      <div>
        <h2 className="sect">{title}</h2>
        <p>{about}</p>
      </div>
      <div>{children}</div>
    </section>
  );
}

/** A native select with the app's own chevron. */
export function Select({ children, ...props }: React.ComponentProps<"select">) {
  return (
    <span className="select">
      <select className="input" {...props}>{children}</select>
      <Icon name="down" />
    </span>
  );
}

export function ErrorText({ error }: { error: string | null }) {
  return error ? <div className="error" role="alert">{error}</div> : null;
}

type ConfirmProps = {
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
  label?: string;
  title: string;
  body: string;
  /** What the confirming button says, e.g. "Delete portfolio". */
  action: string;
  onConfirm: () => void;
};

/** A button that asks before it does something that can't be undone. */
export function ConfirmButton({ children, className = "btn btn-quiet", disabled, label, title, body, action, onConfirm }: ConfirmProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const ask = () => {
    if (typeof dialog.current?.showModal === "function") dialog.current.showModal();
    else if (window.confirm(`${title}\n\n${body}`)) onConfirm(); // browsers on old wall displays have no <dialog>
  };
  return (
    <>
      <button type="button" className={className} disabled={disabled} aria-label={label} title={label} onClick={ask}>{children}</button>
      {/* A click on the backdrop lands on the dialog itself; inside it lands on the content. */}
      <dialog ref={dialog} className="dialog" aria-label={title} style={{ whiteSpace: "normal", textAlign: "left" }} onClick={(e) => e.target === e.currentTarget && isOutside(e) && dialog.current?.close()}>
        <h2 className="sect">{title}</h2>
        <p>{body}</p>
        <div className="dialog-actions">
          <button type="button" className="btn btn-secondary" onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="button" className="btn btn-primary" onClick={() => { dialog.current?.close(); onConfirm(); }}>{action}</button>
        </div>
      </dialog>
    </>
  );
}

function isOutside(e: React.MouseEvent<HTMLElement>): boolean {
  const r = e.currentTarget.getBoundingClientRect();
  return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
}
