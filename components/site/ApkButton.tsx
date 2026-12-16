import type { SiteSettings } from "@/lib/site";

/**
 * Download APK. The link is set in the admin dashboard (Settings); until then the button
 * says "Coming soon" and does nothing.
 */
export default function ApkButton({
  settings,
  size = "md",
  className = "",
}: {
  settings: SiteSettings;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const sizing = {
    sm: "min-h-10 px-[1.1em] text-[0.95rem]",
    md: "min-h-12 px-[1.4em] text-fluid-base",
    lg: "min-h-14 px-[1.8em] text-fluid-lg",
  }[size];
  const base = `inline-flex items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap transition ${sizing} ${className}`;

  if (!settings.apkUrl) {
    return (
      <span aria-disabled="true" className={`${base} cursor-not-allowed bg-white/10 text-copy ring-1 ring-white/20`}>
        APK coming soon
      </span>
    );
  }
  return (
    <a
      href={settings.apkUrl}
      download
      rel="noopener"
      className={`${base} bg-aura text-white shadow-[0_8px_30px_-6px_rgb(91_109_255/0.8)] hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aura-cyan`}
    >
      Download APK
    </a>
  );
}
