"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import ApkButton from "@/components/site/ApkButton";
import type { SiteSettings } from "@/lib/site";

const LINKS = [
  { href: "#wallpapers", label: "Wallpapers" },
  { href: "#how", label: "How it works" },
  { href: "#download", label: "Download" },
];

export function Logo() {
  return (
    <a href="#top" className="flex items-center gap-2.5" aria-label="Auradepth home">
      <Image src="/brand/logo-mark.webp" alt="" width={256} height={256} priority className="h-[clamp(34px,3vw,46px)] w-auto" />
      <span className="font-display text-[clamp(1.15rem,1rem+0.6vw,1.6rem)] font-bold tracking-tight">
        Aura<span className="text-aura">depth</span>
      </span>
    </a>
  );
}

/** Sticky navbar in the same container as the page. Links collapse into a menu below lg. */
export default function SiteHeader({ settings }: { settings: SiteSettings }) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`sticky top-0 z-40 h-(--nav-h) transition-colors ${
        scrolled || open ? "bg-ink-950/85 backdrop-blur-xl" : "bg-transparent"
      }`}
    >
      <div className="container-main flex h-full items-center justify-between gap-4">
        <Logo />
        <nav className="hidden items-center gap-[clamp(1rem,2vw,2.5rem)] lg:flex" aria-label="Main">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} className="text-[clamp(0.95rem,0.9rem+0.2vw,1.125rem)] font-medium text-copy hover:text-white">
              {l.label}
            </a>
          ))}
          <ApkButton settings={settings} size="sm" />
        </nav>
        <button
          className="grid h-11 w-11 place-items-center rounded-full ring-1 ring-white/20 lg:hidden"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          <span className="relative block h-3.5 w-5">
            <span className={`absolute left-0 h-0.5 w-5 rounded bg-white transition ${open ? "top-1.5 rotate-45" : "top-0"}`} />
            <span className={`absolute top-1.5 left-0 h-0.5 w-5 rounded bg-white transition ${open ? "opacity-0" : ""}`} />
            <span className={`absolute left-0 h-0.5 w-5 rounded bg-white transition ${open ? "top-1.5 -rotate-45" : "top-3"}`} />
          </span>
        </button>
      </div>
      {open && (
        <nav className="border-b border-white/10 bg-ink-950/95 backdrop-blur-xl lg:hidden" aria-label="Main">
          <div className="container-main flex flex-col gap-1 py-4">
            {LINKS.map((l) => (
              <a
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className="rounded-xl px-3 py-3 text-fluid-base font-medium text-copy hover:bg-white/5 hover:text-white"
              >
                {l.label}
              </a>
            ))}
            <ApkButton settings={settings} className="mt-2" />
          </div>
        </nav>
      )}
    </header>
  );
}
