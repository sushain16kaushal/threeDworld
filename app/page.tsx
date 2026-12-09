import Link from "next/link";

// Placeholder home page. The store / landing page will go here later.
export default function Home() {
  return (
    <main className="grid flex-1 place-items-center bg-neutral-950 p-6 text-white">
      <div className="max-w-sm text-center">
        <h1 className="text-2xl font-semibold tracking-tight">Depth Wallpapers</h1>
        <p className="mt-2 text-sm text-white/60">3D depth wallpapers that move as you tilt your phone.</p>
        <Link
          href="/preview"
          className="mt-6 inline-block rounded-full bg-white px-5 py-2.5 text-sm font-medium text-black"
        >
          Open live preview
        </Link>
      </div>
    </main>
  );
}
