import type { MetadataRoute } from "next";

import { siteConfig } from "@/config/site";
import { getAllPlaceSlugs, getCitiesWithPlaces } from "@/lib/server/public-api";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [cities, places] = await Promise.all([getCitiesWithPlaces(), getAllPlaceSlugs()]);
  const base = siteConfig.url.replace(/\/$/, "");
  return [
    { url: `${base}/`, changeFrequency: "daily", priority: 1 },
    ...cities.map((c) => ({
      url: `${base}/city/${c.slug}`,
      changeFrequency: "daily" as const,
      priority: 0.8,
    })),
    ...places.map((p) => ({
      url: `${base}/places/${encodeURIComponent(p.slug)}`,
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
  ];
}
