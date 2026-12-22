"use client";

import { useState } from "react";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!email || !password || submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const response = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.message || "Sign-in failed.");
      }
      const next = new URLSearchParams(window.location.search).get("next");
      window.location.href = next && /^\/(?![/\\])/.test(next) ? next : "/";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed.");
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-svh items-center justify-center bg-[#f6f3ee] p-5">
      <div className="w-full max-w-sm rounded-2xl border border-black/8 bg-white p-7 shadow-2xl">
        <div className="flex items-center gap-2.5">
          <img src="/coverpro-logo.png" alt="" className="h-9 w-9 shrink-0 rounded-full" />
          <span className="font-display text-xl font-bold tracking-[-0.03em]">
              Cover<span className="text-[#e8552a]">Pro</span>
            </span>
        </div>
        <p className="mt-5 text-xs tracking-[0.08em] text-[#b8401a] font-mono uppercase">
          Operations console
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-[-.03em]">
          Admin access
        </h1>
        <p className="mt-2 text-sm text-[#6f6975]">
          Sign in with your admin account.
        </p>

        <form method="post" onSubmit={submit} className="mt-6 space-y-3">
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="Email"
            aria-label="Email"
            autoComplete="username"
            autoFocus
            className="h-11 w-full rounded-xl border border-black/10 px-3 text-sm outline-none focus:border-[#e8552a]"
          />
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Password"
            aria-label="Password"
            autoComplete="current-password"
            className="h-11 w-full rounded-xl border border-black/10 px-3 text-sm outline-none focus:border-[#e8552a]"
          />
          {error && <p className="text-xs text-[#9a5953]">{error}</p>}
          <button
            type="submit"
            disabled={!email || !password || submitting}
            className="h-11 w-full rounded-full bg-[#1b1522] text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Checking…" : "Enter"}
          </button>
        </form>
      </div>
    </div>
  );
}
