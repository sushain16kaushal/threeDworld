"use client";

import { useEffect, useState } from "react";
import ApkButton from "@/components/site/ApkButton";
import type { SiteSettings } from "@/lib/site";

export type NavLink = { href: string; label: string };

export function Logo({ href = "#top", className = "" }: { href?: string; className?: string }) {
  return (
    <a href={href} className={`font-serif text-[clamp(1.4rem,1.15rem+0.8vw,2rem)] leading-none font-bold tracking-tight text-ink ${className}`} aria-label="Auradepth home">
      Auradepth
    </a>
  );
}

/**
 * Thin announcement bar + sticky navbar, both in the page's container. Links collapse into a
 * menu below lg.
 */
export default function SiteHeader({
  settings,
  links,
  notice,
  home,
}: {
  settings: SiteSettings;
  links: NavLink[];
  notice: React.ReactNode;
  home?: string;
}) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <>
      <p className="bg-rust px-4 py-2 text-center text-fluid-sm font-semibold text-white">{notice}</p>
      <header
        className={`sticky top-0 z-40 h-(--nav-h) bg-cream/95 backdrop-blur transition-shadow ${
          scrolled || open ? "shadow-[0_1px_0_rgb(22_20_18/0.18)]" : ""
        }`}
      >
        <div className="container-main flex h-full items-center justify-between gap-4 border-b border-ink/20">
          <Logo href={home} />
          <nav className="hidden items-center gap-[clamp(1rem,2.2vw,2.75rem)] lg:flex" aria-label="Main">
            {links.map((l) => (
              <a key={l.href} href={l.href} className="text-[clamp(0.95rem,0.9rem+0.2vw,1.125rem)] font-medium text-ink hover:text-rust">
                {l.label}
              </a>
            ))}
            <ApkButton settings={settings} label="Get the APK" tone="ink" size="sm" />
          </nav>
          <button
            className="grid h-11 w-11 place-items-center rounded-[3px] border border-ink/30 lg:hidden"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
          >
            <span className="relative block h-3.5 w-5">
              <span className={`absolute left-0 h-0.5 w-5 bg-ink transition ${open ? "top-1.5 rotate-45" : "top-0"}`} />
              <span className={`absolute top-1.5 left-0 h-0.5 w-5 bg-ink transition ${open ? "opacity-0" : ""}`} />
              <span className={`absolute left-0 h-0.5 w-5 bg-ink transition ${open ? "top-1.5 -rotate-45" : "top-3"}`} />
            </span>
          </button>
        </div>
        {open && (
          <nav className="border-b border-ink/20 bg-cream lg:hidden" aria-label="Main">
            <div className="container-main flex flex-col py-3">
              {links.map((l) => (
                <a
                  key={l.href}
                  href={l.href}
                  onClick={() => setOpen(false)}
                  className="border-b border-ink/10 px-1 py-3.5 text-fluid-base font-medium text-ink hover:text-rust"
                >
                  {l.label}
                </a>
              ))}
              <ApkButton settings={settings} label="Get the APK" tone="ink" className="mt-4" />
            </div>
          </nav>
        )}
      </header>
    </>
  );
}
