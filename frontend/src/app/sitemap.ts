import type { MetadataRoute } from "next";

import { getAllPlaceSlugs, getCitiesWithPlaces, getLandingPages } from "@/lib/server/public-api";
import { landingPath, siteBase } from "@/lib/seo";

const STATIC_PAGES = [
  { path: "/about", priority: 0.5 },
  { path: "/faq", priority: 0.5 },
  { path: "/contact", priority: 0.4 },
  { path: "/business/register", priority: 0.5 },
  { path: "/terms", priority: 0.2 },
  { path: "/privacy", priority: 0.2 },
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [cities, places, landings] = await Promise.all([
    getCitiesWithPlaces(),
    getAllPlaceSlugs(),
    getLandingPages(),
  ]);
  return [
    { url: `${siteBase}/`, changeFrequency: "daily", priority: 1 },
    ...STATIC_PAGES.map((p) => ({
      url: `${siteBase}${p.path}`,
      changeFrequency: "monthly" as const,
      priority: p.priority,
    })),
    ...cities.map((c) => ({
      url: `${siteBase}/city/${c.slug}`,
      changeFrequency: "daily" as const,
      priority: 0.8,
    })),
    // «کافه در تهران», «اتاق فرار در تهران»… — only combinations that have real places.
    ...landings
      .filter((l) => l.count > 0)
      .map((l) => ({
        url: `${siteBase}${landingPath(l.city, l.category)}`,
        changeFrequency: "daily" as const,
        priority: 0.9,
      })),
    ...places.map((p) => ({
      url: `${siteBase}/places/${encodeURIComponent(p.slug)}`,
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
  ];
}
