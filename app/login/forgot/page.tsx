"use client";

import { useState } from "react";
import Link from "next/link";
import { AuthPage } from "@/components/AuthPage";
import { authClient } from "@/lib/auth/client";
import { errorOf, requestFailure, resetRedirect, SENT_NOTICE } from "@/lib/auth/passwordReset";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const submit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setSent(false);
    const request = () => authClient.requestPasswordReset({ email: email.trim(), redirectTo: resetRedirect(window.location.origin) });
    const failure = requestFailure(await errorOf(request));
    if (failure) setError(failure);
    else setSent(true);
    setBusy(false);
  };

  return (
    <AuthPage title="Reset password" lede="Enter the email you signed up with and we will send you a link to choose a new password.">
      <form onSubmit={submit} className="auth-form">
        <label className="field">
          <span className="field-label">Email</span>
          <input className="input" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <button className="btn btn-primary btn-full" disabled={busy || !email.trim()}>{busy ? "Working" : "Send reset link"}</button>
        <div><Link href="/login" className="btn btn-quiet btn-start">Back to sign in</Link></div>
        {error && <div className="error" role="alert">{error}</div>}
        {sent && <div role="status">{SENT_NOTICE}</div>}
      </form>
    </AuthPage>
  );
}
