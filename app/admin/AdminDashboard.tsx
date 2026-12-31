"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { FeedbackList, Polls, Requests, Team } from "./Engagement";
import PrivateWallpapers from "./PrivateWallpapers";
import { api, initialConfig, loadImage, toWebp, uploadToImageKit } from "@/lib/admin";
import type { CustomRequest } from "@/lib/engagement";
import { newPrivateId } from "@/lib/unlock";
import { SLUG_RE, categoryLabel, resizedUrl, slugify, type SiteSettings, type SiteWallpaper } from "@/lib/site";

type Tab = "wallpapers" | "add" | "private" | "requests" | "team" | "feedback" | "poll" | "settings" | "account";
const TABS: { id: Tab; label: string }[] = [
  { id: "wallpapers", label: "Wallpapers" },
  { id: "add", label: "Add wallpaper" },
  { id: "private", label: "Private" },
  { id: "requests", label: "Custom requests" },
  { id: "team", label: "Team" },
  { id: "feedback", label: "Feedback" },
  { id: "poll", label: "Poll" },
  { id: "settings", label: "APK & site" },
  { id: "account", label: "Account" },
];

export default function AdminDashboard() {
  const [tab, setTab] = useState<Tab>("wallpapers");
  const [wallpapers, setWallpapers] = useState<SiteWallpaper[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    api<SiteWallpaper[]>("/api/admin/wallpapers").then(setWallpapers, (e) => setLoadError(e.message));
  }, []);

  const logout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    window.location.href = "/admin/login";
  };

  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-ink-950/85 backdrop-blur-xl">
        <div className="container-main flex min-h-16 flex-wrap items-center justify-between gap-3 py-2">
          <div className="flex items-center gap-2.5">
            <Image src="/brand/logo-mark.webp" alt="" width={256} height={256} className="h-9 w-9" />
            <span className="font-display text-lg font-bold">
              Aura<span className="text-aura">depth</span> <span className="font-sans font-medium text-copy-muted">admin</span>
            </span>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <Link href="/" target="_blank" className="rounded-full px-3 py-2 text-copy hover:bg-white/5 hover:text-white">
              View site
            </Link>
            <button onClick={logout} className="rounded-full px-3 py-2 text-copy ring-1 ring-white/15 hover:bg-white/5 hover:text-white">
              Log out
            </button>
          </div>
        </div>
        <nav className="container-main flex gap-1 overflow-x-auto pb-2" aria-label="Admin">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`min-h-10 shrink-0 rounded-full px-4 text-sm font-semibold transition ${
                tab === t.id ? "bg-aura text-white" : "text-copy hover:bg-white/5 hover:text-white"
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="container-main flex-1 py-8">
        {loadError && <p className="mb-4 rounded-xl bg-red-500/15 p-3 text-sm text-red-200">{loadError}</p>}
        {tab === "wallpapers" &&
          (wallpapers ? <WallpaperList wallpapers={wallpapers.filter((w) => !w.isPrivate)} onChange={setWallpapers} /> : !loadError && <p className="text-copy">Loading...</p>)}
        {tab === "add" && (
          <AddWallpaper
            wallpapers={wallpapers ?? []}
            onAdded={(list, isPrivate) => {
              setWallpapers(list);
              setTab(isPrivate ? "private" : "wallpapers");
            }}
          />
        )}
        {tab === "private" && wallpapers && (
          <PrivateWallpapers wallpapers={wallpapers.filter((w) => w.isPrivate)} onChange={setWallpapers} />
        )}
        {tab === "requests" && <Requests />}
        {tab === "team" && <Team />}
        {tab === "feedback" && <FeedbackList />}
        {tab === "poll" && <Polls />}
        {tab === "settings" && <SettingsForm />}
        {tab === "account" && <AccountForm />}
      </main>
    </div>
  );
}

// ---------- Wallpapers ----------

function WallpaperList({ wallpapers, onChange }: { wallpapers: SiteWallpaper[]; onChange: (w: SiteWallpaper[]) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (key: string, fn: () => Promise<SiteWallpaper[]>) => {
    setBusy(key);
    setError(null);
    try {
      onChange(await fn());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  };
  const patch = (id: string, body: object) => run(id, () => api(`/api/admin/wallpapers/${id}`, "PATCH", body));
  const move = (i: number, d: number) => {
    const ids = wallpapers.map((w) => w.id);
    const j = i + d;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    run("order", () => api("/api/admin/wallpapers/order", "PUT", { ids }));
  };
  const remove = (w: SiteWallpaper) => {
    if (!window.confirm(`Delete "${w.title}"? Its files on ImageKit are deleted too. This can't be undone.`)) return;
    run(w.id, () => api(`/api/admin/wallpapers/${w.id}`, "DELETE"));
  };
  const published = wallpapers.filter((w) => w.published).length;

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">Wallpapers</h1>
          <p className="mt-1 text-copy-muted">
            {published} of {wallpapers.length} shown on the website, in this order. The hero one is in the big phone at the top.
          </p>
        </div>
        <Link href="/admin/editor" className="rounded-full bg-aura px-5 py-2.5 text-sm font-semibold text-white">
          Open editor
        </Link>
      </div>
      {error && <p className="mt-4 rounded-xl bg-red-500/15 p-3 text-sm text-red-200">{error}</p>}

      <ul className="mt-6 grid gap-3">
        {wallpapers.map((w, i) => (
          <li
            key={w.id}
            className={`flex flex-wrap items-center gap-4 rounded-2xl bg-white/[0.03] p-3 ring-1 ring-white/10 ${
              busy === w.id || busy === "order" ? "opacity-60" : ""
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- ImageKit thumb */}
            <img src={resizedUrl(w.thumbUrl, 120)} alt="" className="aspect-[9/16] w-14 shrink-0 rounded-lg object-cover" />
            <div className="min-w-40 flex-1">
              <EditableText key={w.title} value={w.title} label="Title" onSave={(title) => patch(w.id, { title })} />
              <p className="mt-0.5 text-sm text-copy-muted">
                {categoryLabel(w.category)} · <span className="font-mono text-xs">{w.id}</span>
                {w.featured && <span className="ml-2 rounded-full bg-aura px-2 py-0.5 text-xs font-semibold text-white">Hero</span>}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <label className="flex min-h-10 cursor-pointer items-center gap-2 rounded-full px-3 ring-1 ring-white/15">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-aura-cyan"
                  checked={w.published}
                  disabled={!!busy}
                  onChange={(e) => patch(w.id, { published: e.target.checked })}
                />
                Shown
              </label>
              <MinAppVersion
                key={w.minAppVersionCode}
                value={w.minAppVersionCode}
                disabled={!!busy}
                onSave={(minAppVersionCode) => patch(w.id, { minAppVersionCode })}
              />
              {!w.featured && (
                <SmallButton disabled={!!busy} onClick={() => patch(w.id, { featured: true })}>
                  Make hero
                </SmallButton>
              )}
              <Link href={`/admin/editor?pack=${w.id}`} className="inline-flex min-h-10 items-center rounded-full px-3 ring-1 ring-white/15 hover:bg-white/5">
                Tune
              </Link>
              <SmallButton disabled={!!busy || i === 0} onClick={() => move(i, -1)}>
                Up
              </SmallButton>
              <SmallButton disabled={!!busy || i === wallpapers.length - 1} onClick={() => move(i, 1)}>
                Down
              </SmallButton>
              <SmallButton disabled={!!busy || w.featured} onClick={() => remove(w)} danger>
                Delete
              </SmallButton>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function EditableText({ value, label, onSave }: { value: string; label: string; onSave: (v: string) => void }) {
  // Remounted (key) when the saved value changes, so the draft starts from it.
  const [draft, setDraft] = useState(value);
  const commit = () => {
    const v = draft.trim();
    if (v && v !== value) onSave(v);
    else setDraft(value);
  };
  return (
    <input
      aria-label={label}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      className="w-full rounded-lg bg-transparent px-1 py-0.5 font-semibold text-white outline-none hover:bg-white/5 focus:bg-white/5 focus:outline-1 focus:outline-aura-cyan"
    />
  );
}

/** Older apps hide the wallpaper. Empty: every app shows it. */
function MinAppVersion({ value, disabled, onSave }: { value: number | null; disabled: boolean; onSave: (v: number | null) => void }) {
  const [draft, setDraft] = useState(value?.toString() ?? "");
  const commit = () => {
    const v = draft === "" ? null : Number(draft);
    if (v !== value) onSave(v);
  };
  return (
    <label
      className="flex min-h-10 items-center gap-2 rounded-full px-3 ring-1 ring-white/15"
      title="Lowest app version code that can show this wallpaper. Leave empty unless it needs a feature older apps don't have."
    >
      Min app code
      <input
        type="number"
        min={1}
        step={1}
        inputMode="numeric"
        placeholder="any"
        value={draft}
        disabled={disabled}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        className="w-14 rounded bg-transparent px-1 text-white outline-none focus:bg-white/5 focus:outline-1 focus:outline-aura-cyan"
      />
    </label>
  );
}

export function SmallButton(props: { onClick: () => void; disabled?: boolean; danger?: boolean; children: React.ReactNode }) {
  return (
    <button
      onClick={props.onClick}
      disabled={props.disabled}
      className={`min-h-10 rounded-full px-3 ring-1 transition disabled:opacity-35 ${
        props.danger ? "text-red-300 ring-red-400/30 hover:bg-red-500/10" : "ring-white/15 hover:bg-white/5"
      }`}
    >
      {props.children}
    </button>
  );
}

// ---------- Add ----------

function AddWallpaper({ wallpapers, onAdded }: { wallpapers: SiteWallpaper[]; onAdded: (list: SiteWallpaper[], isPrivate: boolean) => void }) {
  const [title, setTitle] = useState("");
  const [id, setId] = useState("");
  const [idTouched, setIdTouched] = useState(false);
  const [category, setCategory] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [depth, setDepth] = useState<File | null>(null);
  const [bg, setBg] = useState<File | null>(null);
  const [publish, setPublish] = useState(false);
  const [isPrivate, setIsPrivate] = useState(false);
  const [privateId] = useState(newPrivateId);
  const [requestId, setRequestId] = useState("");
  const [requests, setRequests] = useState<CustomRequest[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const categories = useMemo(() => [...new Set(wallpapers.filter((w) => !w.isPrivate).map((w) => w.category))], [wallpapers]);
  const slug = isPrivate ? privateId : idTouched ? id : slugify(title);

  useEffect(() => {
    api<CustomRequest[]>("/api/admin/requests").then(setRequests, () => {}); // optional: a private one works without a request
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cat = isPrivate ? "custom" : slugify(category);
    if (!SLUG_RE.test(slug)) return setError("The id may use only a-z, 0-9 and dashes.");
    if (wallpapers.some((w) => w.id === slug)) return setError(`"${slug}" is already used. Pick another id.`);
    if (!cat) return setError("Pick or type a category.");
    if (!image || !depth) return setError("Choose the image and its depth map.");
    if (depth.type !== "image/png") return setError("The depth map must be a PNG (npm run depth makes one).");

    if (bg && bg.type !== "image/webp") return setError("The background layer must be the bg.webp that npm run bg makes.");

    const urls: string[] = [];
    try {
      setStatus("Reading files...");
      const [img, dep] = await Promise.all([loadImage((urls[0] = URL.createObjectURL(image))), loadImage((urls[1] = URL.createObjectURL(depth)))]);
      if (Math.abs(img.naturalWidth / img.naturalHeight - dep.naturalWidth / dep.naturalHeight) > 0.01) {
        throw new Error("The depth map's shape doesn't match the image. Use the depth.png made for this image.");
      }
      const imageBlob = image.type === "image/webp" ? image : await toWebp(img, img.naturalWidth, 0.92);
      const thumbBlob = await toWebp(img, 360, 0.8);
      const config = initialConfig(dep);

      setStatus("Uploading to ImageKit...");
      const folder = `/auradepth/packs/${slug}`;
      const [up1, up2, up3, up4] = await Promise.all([
        uploadToImageKit(imageBlob, "image.webp", folder),
        uploadToImageKit(depth, "depth.png", folder),
        uploadToImageKit(thumbBlob, "thumb.webp", folder),
        bg ? uploadToImageKit(bg, "bg.webp", folder) : null,
      ]);

      setStatus("Saving...");
      const list = await api<SiteWallpaper[]>("/api/admin/wallpapers", "POST", {
        id: slug,
        title: title.trim(),
        category: cat,
        width: img.naturalWidth,
        height: img.naturalHeight,
        imageUrl: up1.url,
        imageFileId: up1.fileId,
        depthUrl: up2.url,
        depthFileId: up2.fileId,
        thumbUrl: up3.url,
        thumbFileId: up3.fileId,
        bgUrl: up4?.url,
        bgFileId: up4?.fileId,
        config,
        published: publish,
        isPrivate,
        requestId: isPrivate ? requestId : undefined,
      });
      onAdded(list, isPrivate);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add the wallpaper.");
      setStatus(null);
    } finally {
      urls.forEach((u) => URL.revokeObjectURL(u));
    }
  };

  return (
    <section className="max-w-2xl">
      <h1 className="font-display text-2xl font-bold">Add a wallpaper</h1>
      <p className="mt-1 text-copy-muted">
        Upload the image and its depth map (from <code className="font-mono text-sm">npm run depth</code>). Movement, zoom
        and framing are set safely from the depth map; fine-tune them in the editor afterwards.
      </p>
      <form onSubmit={submit} className="glass mt-6 grid gap-5 rounded-3xl p-6">
        <label className="flex cursor-pointer items-center gap-3 text-copy">
          <input type="checkbox" className="h-4 w-4 shrink-0 accent-aura-cyan" checked={isPrivate} onChange={(e) => setIsPrivate(e.target.checked)} />
          Private: for one customer, opened with an unlock code
        </label>
        {isPrivate && (
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-copy">Made for (optional)</span>
            <select className="input bg-ink-900" value={requestId} onChange={(e) => setRequestId(e.target.value)}>
              <option value="">No request</option>
              {requests.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}: {r.idea.slice(0, 60)}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-copy">{isPrivate ? "Title (the customer sees it)" : "Title"}</span>
          <input className="input" required maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Neon Alley" />
        </label>
        {!isPrivate && (
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-copy">Id (in the URL and the app)</span>
              <input
                className="input font-mono"
                value={slug}
                onChange={(e) => {
                  setIdTouched(true);
                  setId(e.target.value.toLowerCase());
                }}
                placeholder="cybercity-neon-alley"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-copy">Category</span>
              <input className="input" list="categories" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="cybercity" />
              <datalist id="categories">
                {categories.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </label>
          </div>
        )}
        <div className="grid gap-5 sm:grid-cols-2">
          <FileField label="Image (WebP, PNG or JPG)" accept="image/webp,image/png,image/jpeg" file={image} onFile={setImage} />
          <FileField label="Depth map (PNG)" accept="image/png" file={depth} onFile={setDepth} />
          <FileField label="Background layer, bg.webp (optional)" accept="image/webp" file={bg} onFile={setBg} />
        </div>
        {!isPrivate && (
          <label className="flex cursor-pointer items-center gap-3 text-copy">
            <input type="checkbox" className="h-4 w-4 accent-aura-cyan" checked={publish} onChange={(e) => setPublish(e.target.checked)} />
            Show on the website right away
          </label>
        )}
        {error && <p className="rounded-xl bg-red-500/15 p-3 text-sm text-red-200">{error}</p>}
        <button disabled={!!status} className="min-h-12 rounded-full bg-aura font-semibold text-white disabled:opacity-60">
          {status ?? "Upload and add"}
        </button>
      </form>
    </section>
  );
}

function FileField({ label, accept, file, onFile }: { label: string; accept: string; file: File | null; onFile: (f: File | null) => void }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-copy">{label}</span>
      <input
        type="file"
        accept={accept}
        onChange={(e) => onFile(e.target.files?.[0] ?? null)}
        className="block w-full text-sm text-copy file:mr-3 file:min-h-10 file:rounded-full file:border-0 file:bg-white/10 file:px-4 file:font-semibold file:text-white hover:file:bg-white/15"
      />
      {file && <span className="mt-1 block truncate text-xs text-copy-muted">{(file.size / 1024 / 1024).toFixed(2)} MB</span>}
    </label>
  );
}

// ---------- Settings ----------

function SettingsForm() {
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [state, setState] = useState<{ ok?: string; error?: string; busy?: boolean }>({});

  useEffect(() => {
    api<SiteSettings>("/api/admin/settings").then(setSettings, (e) => setState({ error: e.message }));
  }, []);
  if (!settings) return <p className="text-copy">{state.error ?? "Loading..."}</p>;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setState({ busy: true });
    try {
      setSettings(await api<SiteSettings>("/api/admin/settings", "PUT", settings));
      setState({ ok: "Saved. The website shows it now." });
    } catch (err) {
      setState({ error: err instanceof Error ? err.message : "Could not save." });
    }
  };
  const field = (key: "apkUrl" | "apkVersion" | "apkSize" | "apkSha256" | "apkReleaseNotes") => ({
    value: settings[key] ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setSettings({ ...settings, [key]: e.target.value }),
  });

  return (
    <section className="max-w-2xl">
      <h1 className="font-display text-2xl font-bold">APK & site</h1>
      <p className="mt-1 text-copy-muted">
        Until there is a link, the website&apos;s download buttons say &quot;APK coming soon&quot;.
      </p>
      <form onSubmit={save} className="glass mt-6 grid gap-5 rounded-3xl p-6">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-copy">APK download link</span>
          <input className="input" type="url" placeholder="https://github.com/.../Auradepth-v1.1.4.apk" {...field("apkUrl")} />
          <span className="mt-1 block text-xs text-copy-muted">
            From the app&apos;s GitHub releases or this website. Saving checks that the file can be downloaded.
            To take the release down, clear the link, version code and SHA-256.
          </span>
        </label>
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-copy">Version name</span>
            <input className="input" placeholder="1.1.4" {...field("apkVersion")} />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-copy">File size (optional)</span>
            <input className="input" placeholder="24 MB" {...field("apkSize")} />
          </label>
        </div>
        <div className="border-t border-white/10 pt-5">
          <h2 className="font-display text-lg font-semibold">App update</h2>
          <p className="mt-1 text-sm text-copy-muted">
            The Android app checks this. When the version code is higher than the installed app&apos;s,
            it shows an update dialog and a notification, from 5 minutes after you publish.
          </p>
        </div>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-copy">Version code</span>
          <input
            className="input"
            type="number"
            min={1}
            step={1}
            inputMode="numeric"
            placeholder="1"
            value={settings.apkVersionCode ?? ""}
            onChange={(e) =>
              setSettings({ ...settings, apkVersionCode: e.target.value === "" ? null : Number(e.target.value) })
            }
          />
          <span className="mt-1 block text-xs text-copy-muted">
            versionCode from app/build.gradle.kts of this APK. Raise it with every release.
          </span>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-copy">SHA-256</span>
          <input className="input" spellCheck={false} autoComplete="off" placeholder="64 characters" {...field("apkSha256")} />
          <span className="mt-1 block text-xs text-copy-muted">
            From the .apk.sha256 file of the same GitHub release. The app refuses a download that doesn&apos;t match.
          </span>
        </label>
        {settings.apkNotBefore && (
          <p className="text-sm text-copy-muted">
            Apps offer the saved release from {new Date(settings.apkNotBefore).toLocaleString()}.
          </p>
        )}
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-copy">Release notes (optional)</span>
          <textarea className="input min-h-28" rows={4} placeholder="What's new in this version" {...field("apkReleaseNotes")} />
        </label>
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            className="size-5 accent-aura-cyan"
            checked={settings.apkForceUpdate}
            onChange={(e) => setSettings({ ...settings, apkForceUpdate: e.target.checked })}
          />
          <span className="text-sm text-copy">Force update (the app&apos;s dialog has no &quot;Later&quot; button)</span>
        </label>
        {state.error && <p className="rounded-xl bg-red-500/15 p-3 text-sm text-red-200">{state.error}</p>}
        {state.ok && <p className="text-sm text-emerald-300">{state.ok}</p>}
        <button disabled={state.busy} className="min-h-12 rounded-full bg-aura font-semibold text-white disabled:opacity-60">
          {state.busy ? "Saving..." : "Save"}
        </button>
      </form>
    </section>
  );
}

// ---------- Account ----------

function AccountForm() {
  const [state, setState] = useState<{ ok?: string; error?: string; busy?: boolean }>({});
  const save = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    if (data.get("next") !== data.get("confirm")) return setState({ error: "The new passwords don't match." });
    setState({ busy: true });
    try {
      await api("/api/admin/password", "POST", { current: data.get("current"), next: data.get("next") });
      form.reset();
      setState({ ok: "Password changed." });
    } catch (err) {
      setState({ error: err instanceof Error ? err.message : "Could not change it." });
    }
  };
  return (
    <section className="max-w-md">
      <h1 className="font-display text-2xl font-bold">Change password</h1>
      <form onSubmit={save} className="glass mt-6 grid gap-5 rounded-3xl p-6">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-copy">Current password</span>
          <input className="input" name="current" type="password" required autoComplete="current-password" />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-copy">New password (8+ characters)</span>
          <input className="input" name="next" type="password" required minLength={8} autoComplete="new-password" />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-copy">New password again</span>
          <input className="input" name="confirm" type="password" required minLength={8} autoComplete="new-password" />
        </label>
        {state.error && <p className="rounded-xl bg-red-500/15 p-3 text-sm text-red-200">{state.error}</p>}
        {state.ok && <p className="text-sm text-emerald-300">{state.ok}</p>}
        <button disabled={state.busy} className="min-h-12 rounded-full bg-aura font-semibold text-white disabled:opacity-60">
          {state.busy ? "Saving..." : "Change password"}
        </button>
      </form>
    </section>
  );
}
