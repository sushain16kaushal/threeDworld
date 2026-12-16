import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Montserrat } from "next/font/google";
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

/** Absolute base for the Open Graph image: NEXT_PUBLIC_SITE_URL, else Vercel's production domain. */
const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Auradepth · 3D depth wallpapers that move with you",
    template: "%s · Auradepth",
  },
  description:
    "Live 3D depth wallpapers for Android. Tilt your phone and the scene moves with you: neon cities, water and nature.",
  applicationName: "Auradepth",
  openGraph: {
    type: "website",
    siteName: "Auradepth",
    title: "Auradepth · 3D depth wallpapers that move with you",
    description: "Live 3D depth wallpapers for Android. Tilt your phone and the scene moves with you.",
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#07071d",
  viewportFit: "cover", // lets the wallpaper run under the notch / gesture bar
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${display.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
