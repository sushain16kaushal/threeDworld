"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SmallButton } from "./AdminDashboard";
import { api } from "@/lib/admin";
import { whatsappUrl } from "@/lib/engagement";
import { resizedUrl, type SiteWallpaper } from "@/lib/site";
import type { Unlock } from "@/lib/unlock";

/** Wallpapers made for one customer, each with the code that opens it in the app. */
export default function PrivateWallpapers({
  wallpapers,
  onChange,
}: {
  wallpapers: SiteWallpaper[];
  onChange: (w: SiteWallpaper[]) => void;
}) {
  const [unlocks, setUnlocks] = useState<Unlock[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    api<Unlock[]>("/api/admin/unlocks").then(setUnlocks, (e) => setError(e.message));
  }, []);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };
  const patch = (id: string, body: object) =>
    run(async () => setUnlocks(await api<Unlock[]>(`/api/admin/unlocks/${id}`, "PATCH", body)));
  const remove = (w: SiteWallpaper) => {
    if (!window.confirm(`Delete "${w.title}", its code and its files? A new phone can't get it any more. This can't be undone.`)) return;
    run(async () => onChange(await api<SiteWallpaper[]>(`/api/admin/wallpapers/${w.id}`, "DELETE")));
  };

  return (
    <section>
      <h1 className="font-display text-2xl font-bold">Private wallpapers</h1>
      <p className="mt-1 max-w-[65ch] text-copy-muted">
        Made for one customer. Never on the website or in the app&apos;s collection: only the code opens it, in the
        app&apos;s Redeem code screen. Add one under Add wallpaper.
      </p>
      {error && <p className="mt-4 rounded-xl bg-red-500/15 p-3 text-sm text-red-200">{error}</p>}
      {!unlocks && !error && <p className="mt-6 text-copy">Loading...</p>}
      {unlocks && !wallpapers.length && <p className="mt-6 text-copy">No private wallpapers yet.</p>}
      <ul className="mt-6 grid gap-3">
        {unlocks &&
          wallpapers.map((w) => {
            const u = unlocks.find((x) => x.wallpaperId === w.id);
            if (!u) return null;
            const message = `Hi${u.customerName ? ` ${u.customerName}` : ""}, your 3D wallpaper "${w.title}" is ready!\n\nOpen the Auradepth app, tap Redeem code and enter:\n${u.code}\n\nIt works on up to ${u.maxDevices} ${u.maxDevices === 1 ? "phone" : "phones"}. Get the app or the latest version here: ${window.location.origin}`;
            return (
              <li key={w.id} className="flex flex-wrap items-center gap-4 rounded-2xl bg-white/[0.03] p-3 ring-1 ring-white/10">
                {/* eslint-disable-next-line @next/next/no-img-element -- ImageKit thumb */}
                <img src={resizedUrl(w.thumbUrl, 120)} alt="" className="aspect-[9/16] w-14 shrink-0 rounded-lg object-cover" />
                <div className="min-w-56 flex-1">
                  <p className="font-semibold text-white">{w.title}</p>
                  <p className="mt-1 font-mono text-lg text-aura-cyan">{u.code}</p>
                  <p className="mt-0.5 text-sm text-copy-muted">
                    {u.customerName ? `For ${u.customerName} · ` : ""}
                    {u.devices} of {u.maxDevices} phones used{u.active ? "" : " · Code is off"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  {u.customerWhatsapp && (
                    <a
                      href={whatsappUrl(u.customerWhatsapp, message)}
                      target="_blank"
                      rel="noopener"
                      className="inline-flex min-h-10 items-center rounded-full bg-aura px-4 font-semibold text-white"
                    >
                      Send on WhatsApp
                    </a>
                  )}
                  <SmallButton
                    onClick={() =>
                      run(async () => {
                        await navigator.clipboard.writeText(message);
                        setCopied(w.id);
                      })
                    }
                  >
                    {copied === w.id ? "Copied" : "Copy message"}
                  </SmallButton>
                  <Link href={`/admin/editor?pack=${w.id}`} className="inline-flex min-h-10 items-center rounded-full px-3 ring-1 ring-white/15 hover:bg-white/5">
                    Tune
                  </Link>
                  <label className="flex min-h-10 items-center gap-2 rounded-full px-3 ring-1 ring-white/15">
                    Phones
                    <select
                      className="bg-ink-900 text-white"
                      value={u.maxDevices}
                      disabled={busy}
                      onChange={(e) => patch(w.id, { maxDevices: Number(e.target.value) })}
                    >
                      {[...new Set([1, 2, 3, 4, 5, 10, u.maxDevices])].sort((a, b) => a - b).map((n) => (
                        <option key={n}>{n}</option>
                      ))}
                    </select>
                  </label>
                  <SmallButton
                    disabled={busy || !u.devices}
                    onClick={() =>
                      window.confirm("Forget the phones that used this code? The customer can then use it on new ones.") &&
                      patch(w.id, { resetDevices: true })
                    }
                  >
                    Reset phones
                  </SmallButton>
                  <SmallButton disabled={busy} onClick={() => patch(w.id, { active: !u.active })}>
                    {u.active ? "Turn code off" : "Turn code on"}
                  </SmallButton>
                  <SmallButton danger disabled={busy} onClick={() => remove(w)}>
                    Delete
                  </SmallButton>
                </div>
              </li>
            );
          })}
      </ul>
    </section>
  );
}
