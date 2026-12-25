import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";
import { getPublicSiteData } from "@/lib/server/data";
import { previewImageUrl } from "@/lib/site";

/**
 * /sitemap.xml: the landing page, with every shown wallpaper as an image (for image search), and /custom.
 * Uses the landing page's cached data, so an admin change updates it too.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { wallpapers, settings } = await getPublicSiteData();
  const lastModified = [settings.updatedAt, ...wallpapers.map((w) => w.updatedAt)]
    .filter((d): d is string => d != null)
    .sort()
    .at(-1);
  return [
    {
      url: `${SITE_URL}/`,
      ...(lastModified && { lastModified }),
      images: wallpapers.map((w) => previewImageUrl(w.imageUrl)),
    },
    { url: `${SITE_URL}/custom` },
  ];
}
