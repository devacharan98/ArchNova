import type { MetadataRoute } from "next";
import { resolveSiteOrigin } from "@/lib/archnova/siteConfig";

export default function robots(): MetadataRoute.Robots {
  const origin = resolveSiteOrigin();
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/workspace"],
      disallow: ["/api/"],
    },
    sitemap: `${origin}/sitemap.xml`,
  };
}
