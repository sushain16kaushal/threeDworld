import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

/** /robots.txt: the landing page is public, the admin tools and the API are not for search. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/preview", "/api/"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
