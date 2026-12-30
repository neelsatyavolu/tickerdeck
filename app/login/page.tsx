"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AuthPage } from "@/components/AuthPage";
import { authClient } from "@/lib/auth/client";
import { FORGOT_PATH, passwordChangedNotice } from "@/lib/auth/passwordReset";
import { xanomMessage } from "@/lib/xanom/messages";

type Mode = "sign-in" | "sign-up";

function sameOriginPath(next: string | null): string {
  try {
    const url = new URL(next ?? "/", window.location.origin);
    return url.origin === window.location.origin ? url.pathname + url.search : "/";
  } catch {
    return "/";
  }
}

/** The server only follows same-site paths in `return`, so `next` can pass through as is. */
function xanomStart(next: string | null): string {
  return `/api/xanom/start?intent=signin${next ? `&return=${encodeURIComponent(next)}` : ""}`;
}

function LoginForm() {
  const params = useSearchParams();
  const [mode, setMode] = useState<Mode>("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(() => xanomMessage(params.get("xanom")));
  const [notice, setNotice] = useState<string | null>(() => passwordChangedNotice(params));

  const submit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result =
        mode === "sign-in"
          ? await authClient.signIn.email({ email: email.trim(), password })
          : await authClient.signUp.email({ email: email.trim(), password, name: email.trim().split("@")[0] });
      if (result.error) {
        setError(result.error.message ?? "Sign-in failed.");
        return;
      }
      const session = await authClient.getSession();
      if (!session.data?.user) {
        setNotice("Check your email to verify the account, then sign in.");
        setMode("sign-in");
        return;
      }
      // Full navigation so the proxy sees the new session cookie.
      window.location.assign(sameOriginPath(params.get("next")));
    } catch {
      setError("Could not reach the sign-in service. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthPage
      title={mode === "sign-in" ? "Sign in" : "Create account"}
      lede="Portfolios, live prices and forecasts, with an analyst that runs on your own ChatGPT or Grok subscription."
    >
      <div className="mt-32">
        <a className="btn btn-primary btn-full" href={xanomStart(params.get("next"))}>Continue with Xanom</a>
        <p className="cap mt-8">One account for tickerquill and the other Xanom apps. New here? It creates your account.</p>
      </div>
      <div className="auth-or cap">or use your email</div>
      <form onSubmit={submit} className="auth-form">
        <label className="field">
          <span className="field-label">Email</span>
          <input className="input" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field">
          <span className="field-label">Password</span>
          <input
            className="input"
            type="password"
            required
            minLength={8}
            autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <button className="btn btn-secondary btn-full" disabled={busy || !email || password.length < 8}>
          {busy ? "Working" : mode === "sign-in" ? "Sign in" : "Create account"}
        </button>
        <div className="spread">
          <button type="button" className="btn btn-quiet btn-start" onClick={() => { setMode(mode === "sign-in" ? "sign-up" : "sign-in"); setError(null); }}>
            {mode === "sign-in" ? "Create an account instead" : "I already have an account"}
          </button>
          {mode === "sign-in" && <Link href={FORGOT_PATH} className="btn btn-quiet" style={{ marginRight: -14 }}>Forgot password?</Link>}
        </div>
        {error && <div className="error" role="alert">{error}</div>}
        {notice && <div role="status">{notice}</div>}
      </form>
    </AuthPage>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
