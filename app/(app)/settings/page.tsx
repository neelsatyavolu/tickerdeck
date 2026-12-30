"use client";

import { useEffect, useState } from "react";
import { useAssistant } from "@/components/Assistant";
import { AssistantDefaults } from "@/components/AssistantDefaults";
import { Brokerages } from "@/components/Brokerages";
import { ThemePicker } from "@/components/Theme";
import { XanomAccount } from "@/components/XanomAccount";
import { Icon } from "@/components/Icon";
import { Reveal } from "@/components/motion";
import { ErrorText, Setting } from "@/components/ui";
import { authClient } from "@/lib/auth/client";

type Provider = "codex" | "grok";

const INFO: Record<Provider, { name: string; plan: string; paste: string }> = {
  codex: {
    name: "ChatGPT",
    plan: "Uses your ChatGPT Plus or Pro subscription through the Codex sign-in.",
    paste: "After you approve, the tab lands on a localhost page that won't load. Copy the full address from that tab's address bar and paste it here.",
  },
  grok: {
    name: "Grok",
    plan: "Uses your SuperGrok or X Premium subscription through the Grok CLI sign-in.",
    paste: "After you approve, copy the code xAI shows (or the full address of the page it redirects to) and paste it here.",
  },
};

async function post(url: string, body?: object): Promise<{ ok?: boolean; error?: string; authorizeUrl?: string }> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `Request failed (${res.status}).`);
  return json;
}

const PREPARE_EVERY = 8 * 60_000; // the server keeps a sign-in attempt for 10 minutes

function Connection({ provider, connected, onChange }: { provider: Provider; connected: boolean; onChange: () => Promise<void> }) {
  const [pending, setPending] = useState(false);
  const [pasted, setPasted] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signInUrl, setSignInUrl] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const info = INFO[provider];

  // Prepare the sign-in link ahead of time so "Connect" is a real link that
  // opens a new tab (no popup blockers, and this page never navigates away).
  // Not refreshed while a sign-in is in progress, or the pasted code wouldn't match.
  useEffect(() => {
    if (connected || pending) return;
    let cancelled = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const prepare = () => {
      post(`/api/ai/${provider}/start`)
        .then(({ authorizeUrl }) => {
          if (cancelled || !authorizeUrl) return;
          clearTimeout(retry);
          setSignInUrl(authorizeUrl);
          setError(null);
        })
        .catch((err) => {
          if (cancelled) return;
          const message = err instanceof Error ? err.message : "Could not prepare sign-in.";
          setError(message);
          // The limiter's window is one minute. Waiting for the 8-minute refresh leaves the button dead.
          if (message.startsWith("Too many requests")) {
            clearTimeout(retry);
            retry = setTimeout(() => {
              setError(null);
              setAttempt((n) => n + 1);
            }, 60_000);
          }
        });
    };
    prepare();
    const id = setInterval(prepare, PREPARE_EVERY);
    return () => {
      cancelled = true;
      clearInterval(id);
      clearTimeout(retry);
    };
  }, [provider, connected, pending, attempt]);

  const complete = async () => {
    setBusy(true);
    setError(null);
    try {
      await post(`/api/ai/${provider}/complete`, { callback: pasted.trim() });
      setPending(false);
      setPasted("");
      setSignInUrl(null);
      await onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  };

  const disconnect = async () => {
    setBusy(true);
    try {
      await post(`/api/ai/${provider}/logout`);
      await onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not disconnect.");
    } finally {
      setBusy(false);
    }
  };

  const signInLink = (label: string, className: string) =>
    signInUrl ? (
      <a className={className} href={signInUrl} target="_blank" rel="noopener noreferrer" onClick={() => setPending(true)}>
        {label}<Icon name="out" />
      </a>
    ) : error ? (
      <button type="button" className={className} onClick={() => { setError(null); setAttempt((n) => n + 1); }}>Try again</button>
    ) : (
      <button className={className} disabled>Preparing sign-in…</button>
    );

  return (
    <div className="card">
      <div className="setting-row">
        <div>
          <h3 className="name">{info.name}</h3>
          <p className="cap">{info.plan}</p>
        </div>
        <div className="row">
          {connected ? (
            <>
              <span className="status"><span className="dot ok" />Connected</span>
              <button className="btn btn-secondary" onClick={disconnect} disabled={busy}>Disconnect</button>
            </>
          ) : (
            !pending && signInLink(`Connect ${info.name}`, "btn btn-secondary")
          )}
        </div>
      </div>
      <Reveal open={!connected && pending}>
        <form className="stack mt-16" onSubmit={(e) => { e.preventDefault(); complete(); }}>
          <p>Sign-in opened in a new tab. {info.paste}</p>
          <input className="input code" value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder="Paste the address or code" aria-label={`${info.name} address or code`} autoFocus spellCheck={false} autoComplete="off" />
          <div className="row">
            <button className="btn btn-primary" disabled={busy || !pasted.trim()}>{busy ? "Connecting" : "Finish connecting"}</button>
            {signInLink("Open sign-in again", "btn btn-quiet")}
            <button type="button" className="btn btn-quiet" onClick={() => setPending(false)}>Cancel</button>
          </div>
        </form>
      </Reveal>
      <ErrorText error={error} />
    </div>
  );
}

export default function SettingsPage() {
  const { status, refreshStatus } = useAssistant();
  const session = authClient.useSession();
  const email = session.data?.user?.email ?? null;
  const userId = session.data?.user?.id ?? null;
  const [signingOut, setSigningOut] = useState(false);

  const signOut = async () => {
    setSigningOut(true);
    // Drop AI tokens first, while the session still lets the request through the proxy.
    await fetch("/auth/signout", { method: "POST" }).catch(() => {});
    await authClient.signOut().catch(() => {});
    // Full reload on purpose: /login lives outside the signed-in app shell.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/login");
  };

  return (
    <>
      <div className="page-head"><h1 className="title">Settings</h1></div>

      <Setting first title="AI subscriptions" about="The assistant runs on your own subscription. Sign-in tokens are kept in secure cookies in this browser and are never saved to the database.">
        {(["codex", "grok"] as const).map((p) => (
          <Connection key={p} provider={p} connected={Boolean(status?.[p])} onChange={refreshStatus} />
        ))}
      </Setting>

      <Setting title="Assistant defaults" about="Saved in this browser, like your sign-ins. You can still switch the model in the assistant window.">
        <AssistantDefaults connected={status} />
      </Setting>

      <Brokerages />

      <Setting title="Appearance" about="The theme is saved in this browser, so a wall display can look different from your laptop.">
        <ThemePicker />
      </Setting>

      <Setting title="Account" about="How you sign in to tickerquill.">
        <div className="card">
          <div className="setting-row">
            <div>
              <div className="name" style={{ overflowWrap: "anywhere" }}>{email ?? "…"}</div>
              {userId && <p className="cap">User id <span className="code">{userId}</span></p>}
            </div>
            <button className="btn btn-secondary" onClick={signOut} disabled={signingOut}>Sign out</button>
          </div>
          <XanomAccount />
        </div>
      </Setting>
    </>
  );
}
