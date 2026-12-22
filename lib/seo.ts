import type { SiteSettings } from "@/lib/site";

/**
 * The site's public address, no trailing slash: NEXT_PUBLIC_SITE_URL, else Vercel's production
 * domain. Used by the canonical link, Open Graph, robots.txt, sitemap.xml and structured data.
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")
).replace(/\/+$/, "");

export const SITE_TITLE = "3D Wallpapers & Depth Live Wallpapers for Android · Auradepth";
export const SITE_DESCRIPTION =
  "3D depth wallpapers for Android that move when you tilt your phone. Preview live wallpapers in anime, space, nature, water and cybercity styles.";

/**
 * Structured data (schema.org) for the landing page. Only facts the page itself shows: no
 * ratings or price, since Google treats made-up ones as spam.
 */
export function landingJsonLd({
  settings,
  faq,
  image,
}: {
  settings: SiteSettings;
  faq: { q: string; a: string }[];
  image: string | null;
}) {
  const org = { "@id": `${SITE_URL}/#organization` };
  return {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Organization", ...org, name: "Auradepth", url: `${SITE_URL}/`, logo: `${SITE_URL}/icon.png` },
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        name: "Auradepth",
        url: `${SITE_URL}/`,
        description: SITE_DESCRIPTION,
        inLanguage: "en",
        publisher: org,
      },
      {
        "@type": "MobileApplication",
        "@id": `${SITE_URL}/#app`,
        name: "Auradepth",
        description: SITE_DESCRIPTION,
        url: `${SITE_URL}/`,
        operatingSystem: "Android",
        applicationCategory: "PersonalizationApplication",
        publisher: org,
        ...(image && { image }),
        ...(settings.apkUrl && { downloadUrl: settings.apkUrl }),
        ...(settings.apkVersion && { softwareVersion: settings.apkVersion.replace(/^v/i, "") }),
      },
      {
        "@type": "FAQPage",
        "@id": `${SITE_URL}/#faq`,
        mainEntity: faq.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    ],
  };
}
