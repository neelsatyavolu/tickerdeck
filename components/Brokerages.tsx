"use client";

import { useCallback, useEffect, useState } from "react";
import { createLinkToken, listBrokerages, syncBrokerage, unlinkBrokerage } from "@/lib/client/plaid";
import { timeAgo } from "@/lib/format";
import { syncSummary } from "@/lib/plaid/summary";
import type { PlaidItem } from "@/lib/plaid/types";
import { PlaidLinkSession, savePendingLink, type PendingLink } from "./PlaidLink";
import { usePortfolios } from "./Portfolios";
import { ConfirmButton, ErrorText, Setting } from "./ui";

const CONNECT = "connect";

function syncedLabel(item: PlaidItem): string {
  if (item.status === "login_required") return "Sign-in needed";
  return item.last_synced_at ? `Synced ${timeAgo(Date.parse(item.last_synced_at))}` : "Not synced yet";
}

/** Settings section for brokerages linked through Plaid. Renders nothing unless this user may link them. */
export function Brokerages() {
  const { refresh: refreshPortfolios } = usePortfolios();
  const [items, setItems] = useState<PlaidItem[] | null>(null);
  const [pending, setPending] = useState<PendingLink | null>(null);
  /** What is in flight: a link's id, or CONNECT. */
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // A failed load leaves the section hidden, the same as for a user who can't link brokerages.
  const load = useCallback(
    () =>
      listBrokerages().then(
        (r) => setItems(r.enabled ? r.items : null),
        () => setItems(null),
      ),
    [],
  );

  useEffect(() => {
    load();
  }, [load]);

  const reload = useCallback(() => Promise.all([load(), refreshPortfolios()]), [load, refreshPortfolios]);

  const start = async (itemId?: string) => {
    setBusy(itemId ?? CONNECT);
    setNotice(null);
    setError(null);
    try {
      const next = { token: await createLinkToken(itemId), itemId };
      savePendingLink(next);
      setPending(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open Plaid.");
      setBusy(null);
    }
  };

  const onSettled = useCallback(
    async (outcome: { message?: string; error?: string }) => {
      setPending(null);
      setNotice(outcome.message ?? null);
      setError(outcome.error ?? null);
      await reload();
      setBusy(null);
    },
    [reload],
  );

  const sync = async (item: PlaidItem) => {
    setBusy(item.id);
    setNotice(null);
    setError(null);
    try {
      setNotice(syncSummary(await syncBrokerage(item.id)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sync failed.");
    }
    await reload();
    setBusy(null);
  };

  const unlink = async (item: PlaidItem) => {
    setBusy(item.id);
    setNotice(null);
    setError(null);
    try {
      await unlinkBrokerage(item.id);
      setNotice(`Unlinked ${item.institution}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not unlink.");
    }
    await reload();
    setBusy(null);
  };

  if (!items) return null;

  return (
    <Setting title="Brokerages" about="Link a brokerage through Plaid and each of its accounts becomes a read-only portfolio that mirrors your positions. Your brokerage password never reaches tickerquill, and the access Plaid grants is stored encrypted.">
      <div className="card">
        {items.map((item) => (
          <div key={item.id} className="setting-row">
            <div>
              <h3 className="name">{item.institution}</h3>
              <span className="status"><span className={`dot ${item.status === "ok" ? "ok" : "err"}`} />{syncedLabel(item)}</span>
              {item.last_error && <p className="cap">{item.last_error}</p>}
            </div>
            <div className="row">
              <ConfirmButton disabled={busy !== null} title={`Unlink ${item.institution}?`} body="Its portfolios stay and become editable. A free Plaid plan does not give the link back." action={`Unlink ${item.institution}`} onConfirm={() => unlink(item)}>Unlink</ConfirmButton>
              {item.status === "login_required" ? (
                <button className="btn btn-primary" onClick={() => start(item.id)} disabled={busy !== null}>Reconnect</button>
              ) : (
                <button className="btn btn-secondary" onClick={() => sync(item)} disabled={busy !== null}>{busy === item.id ? "Syncing" : "Sync now"}</button>
              )}
            </div>
          </div>
        ))}
        <div className="setting-row">
          <p>{items.length === 0 ? "No brokerage linked yet." : "Link another account."}</p>
          <button className="btn btn-secondary" onClick={() => start()} disabled={busy !== null}>{busy === CONNECT ? "Opening Plaid" : "Connect a brokerage"}</button>
        </div>
        {notice && <p className="cap mt-16" role="status">{notice}</p>}
        <ErrorText error={error} />
      </div>
      {pending && <PlaidLinkSession pending={pending} onSettled={onSettled} />}
    </Setting>
  );
}
