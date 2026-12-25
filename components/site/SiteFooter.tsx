import ApkButton from "@/components/site/ApkButton";
import { Logo, type NavLink } from "@/components/site/SiteHeader";
import type { SiteSettings } from "@/lib/site";

export default function SiteFooter({ settings, links, home }: { settings: SiteSettings; links: NavLink[]; home?: string }) {
  return (
    <footer className="border-t border-ink/20">
      <div className="container-main grid gap-8 py-[clamp(2rem,3.5vw,3.5rem)] sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr] lg:divide-x lg:divide-ink/20">
        <div>
          <Logo href={home} />
          <p className="mt-3 max-w-[32ch] text-fluid-sm text-body">3D depth live wallpapers for Android.</p>
        </div>
        <nav aria-label="Footer" className="lg:pl-[clamp(1.5rem,3vw,3rem)]">
          <p className="text-fluid-sm font-bold text-ink">Quick links</p>
          <ul className="mt-3 space-y-1.5 text-fluid-sm">
            {links.map((l) => (
              <li key={l.href}>
                <a href={l.href} className="text-body hover:text-rust">
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="lg:pl-[clamp(1.5rem,3vw,3rem)]">
          <p className="text-fluid-sm font-bold text-ink">Get the app</p>
          <div className="mt-3">
            <ApkButton settings={settings} tone="ink" size="sm" />
          </div>
        </div>
      </div>
      <p className="bg-rust px-4 py-2.5 text-center text-fluid-sm font-medium text-white">
        © Auradepth. All rights reserved.
      </p>
    </footer>
  );
}
