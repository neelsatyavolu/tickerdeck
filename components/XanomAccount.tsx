"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Icon } from "./Icon";
import { isSuccess, xanomMessage } from "@/lib/xanom/messages";

type Status = { linked: boolean; email: string | null; manageUrl: string };

/** Settings → Account: link this account to Xanom, or show that it is linked. */
export function XanomAccount() {
  return (
    <Suspense>
      <XanomAccountInner />
    </Suspense>
  );
}

function XanomAccountInner() {
  const [status, setStatus] = useState<Status | null>(null);
  const [failed, setFailed] = useState(false);
  // The outcome of a link or convert that just came back from accounts.xanom.co.
  const result = useSearchParams().get("xanom");

  useEffect(() => {
    let cancelled = false;
    fetch("/api/xanom/status")
      .then((r) => r.json())
      .then((body) => {
        if (cancelled) return;
        if (body?.ok) setStatus(body.data as Status);
        else setFailed(true);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, []);

  const message = xanomMessage(result);

  return (
    <>
      {status?.linked ? (
        <div className="setting-row">
          <div>
            <div className="name">Xanom account</div>
            <p className="cap">Signed in as {status.email}</p>
          </div>
          <a className="btn btn-secondary" href={status.manageUrl} target="_blank" rel="noopener noreferrer">
            Manage at accounts.xanom.co<Icon name="out" />
          </a>
        </div>
      ) : status ? (
        <div className="setting-row">
          <div>
            <div className="name">Xanom account</div>
            <p className="cap">Signs you in to tickerquill and the other Xanom apps with one click. Your email and password keep working.</p>
          </div>
          <div className="row">
            <a className="btn btn-secondary" href="/api/xanom/start?intent=convert&return=/settings">Convert to Xanom account</a>
            <a className="btn btn-quiet" href="/api/xanom/start?intent=link&return=/settings">Link an existing Xanom account</a>
          </div>
        </div>
      ) : failed ? (
        <div className="setting-row"><p className="cap">Couldn&apos;t load your Xanom status.</p></div>
      ) : null}
      {message && <div className={isSuccess(result) ? "mt-16" : "error"} role={isSuccess(result) ? "status" : "alert"}>{message}</div>}
    </>
  );
}
