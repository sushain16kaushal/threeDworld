"use client";

import Image from "next/image";
import { useState } from "react";

export default function LoginForm() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: form.get("email"), password: form.get("password") }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Could not log in.");
      // Only same-site paths, so a crafted ?next= can't send the admin elsewhere. Browsers read
      // "/\evil.com" as "//evil.com", so backslashes are refused too.
      const next = new URLSearchParams(window.location.search).get("next");
      const safe = !!next && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\");
      window.location.href = safe ? next : "/admin";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not log in.");
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="glass relative w-full max-w-sm rounded-3xl p-8">
      <Image src="/brand/logo-mark.webp" alt="" width={256} height={256} className="mx-auto h-16 w-16" />
      <h1 className="mt-4 text-center font-display text-2xl font-bold">
        Aura<span className="text-aura">depth</span> admin
      </h1>
      <label className="mt-8 block">
        <span className="mb-1.5 block text-sm font-medium text-copy">Email</span>
        <input name="email" type="email" required autoComplete="username" className="input" />
      </label>
      <label className="mt-4 block">
        <span className="mb-1.5 block text-sm font-medium text-copy">Password</span>
        <input name="password" type="password" required autoComplete="current-password" className="input" />
      </label>
      {error && <p className="mt-4 text-sm text-red-300">{error}</p>}
      <button disabled={busy} className="mt-6 min-h-12 w-full rounded-full bg-aura font-semibold text-white disabled:opacity-60">
        {busy ? "Logging in..." : "Log in"}
      </button>
    </form>
  );
}
