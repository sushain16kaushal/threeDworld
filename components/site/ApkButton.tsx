import type { SiteSettings } from "@/lib/site";

/**
 * Download APK. The link is set in the admin dashboard (Settings); until then the button
 * says "APK coming soon" and does nothing.
 *
 * tone: "rust" is the main call to action, "ink" the compact black one in the navbar.
 */
export default function ApkButton({
  settings,
  label = "Download APK",
  tone = "rust",
  size = "md",
  className = "",
}: {
  settings: SiteSettings;
  label?: string;
  tone?: "rust" | "ink";
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const sizing = {
    sm: "min-h-10 px-[1.1em] text-[clamp(0.9rem,0.86rem+0.15vw,1.05rem)]",
    md: "min-h-12 px-[1.4em] text-fluid-base",
    lg: "min-h-13 px-[1.6em] text-fluid-lg",
  }[size];
  const base = `inline-flex items-center justify-center rounded-[3px] font-semibold whitespace-nowrap transition ${sizing} ${className}`;

  if (!settings.apkUrl) {
    return (
      <span aria-disabled="true" className={`${base} cursor-not-allowed border border-ink/30 bg-cream-deep text-soft`}>
        APK coming soon
      </span>
    );
  }
  const colors =
    tone === "ink" ? "bg-ink text-cream hover:bg-black" : "bg-rust text-white shadow-[0_6px_18px_-8px_rgb(177_60_11/0.8)] hover:bg-rust-dark";
  return (
    <a
      href={settings.apkUrl}
      download
      rel="noopener"
      className={`${base} ${colors} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink`}
    >
      {label}
    </a>
  );
}
