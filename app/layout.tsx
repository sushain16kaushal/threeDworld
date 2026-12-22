import type { Metadata, Viewport } from "next";
import { Fraunces, Geist, Geist_Mono, Montserrat } from "next/font/google";
import { SITE_DESCRIPTION, SITE_TITLE, SITE_URL } from "@/lib/seo";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

/** Headings: a geometric sans close to the logo's wordmark. */
const display = Montserrat({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
});

/** Landing page headings and wordmark: a sturdy editorial serif. */
const serif = Fraunces({
  variable: "--font-serif",
  subsets: ["latin"],
  weight: ["600", "700"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_TITLE, template: "%s · Auradepth" },
  description: SITE_DESCRIPTION,
  keywords: [
    "3D wallpapers",
    "wallpapers",
    "depth wallpapers",
    "3D live wallpapers",
    "live wallpapers for Android",
    "parallax wallpapers",
    "depth effect wallpaper",
    "moving wallpapers",
  ],
  applicationName: "Auradepth",
  openGraph: { type: "website", siteName: "Auradepth", title: SITE_TITLE, description: SITE_DESCRIPTION, url: "/" },
  twitter: { card: "summary_large_image", title: SITE_TITLE, description: SITE_DESCRIPTION },
  robots: { index: true, follow: true, googleBot: { "max-image-preview": "large" } },
};

export const viewport: Viewport = {
  themeColor: "#07071d",
  viewportFit: "cover", // lets the wallpaper run under the notch / gesture bar
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${display.variable} ${serif.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
