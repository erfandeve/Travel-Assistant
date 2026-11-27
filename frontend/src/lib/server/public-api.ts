import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import type { Category, City, Paginated, PlaceCard, PlaceDetail } from "@/lib/api/types";

/**
 * Cached, server-side reads of public data for SEO pages (home, city, place, sitemap).
 * Every call has a timeout and a fallback so builds/prerenders never fail when the
 * backend is unreachable; entries refresh within minutes.
 */

const BACKEND = (process.env.BACKEND_INTERNAL_URL || "http://localhost:8000").replace(/\/$/, "");

async function getJSON<T>(path: string, fallback: T): Promise<T> {
  try {
    const res = await fetch(`${BACKEND}/api/v1${path}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(6000),
    });
    if (res.status === 404) return fallback;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } catch (error) {
    console.warn(`[public-api] ${path} failed: ${(error as Error).message}`);
    return fallback;
  }
}

const EMPTY_PAGE: Paginated<PlaceCard> = { count: 0, next: null, previous: null, results: [] };

export async function getFeaturedPlaces(): Promise<PlaceCard[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("places");
  const page = await getJSON("/places/?featured=true&page_size=8", EMPTY_PAGE);
  return page.results;
}

export async function getCitiesWithPlaces(): Promise<City[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("cities");
  return getJSON<City[]>("/cities/?has_places=true", []);
}

export async function getCity(slug: string): Promise<City | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("cities");
  return getJSON<City | null>(`/cities/${encodeURIComponent(slug)}/`, null);
}

export async function getCategories(): Promise<Category[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("categories");
  return getJSON<Category[]>("/categories/", []);
}

export async function getCityPlaces(city: string, category: string | null, page: number) {
  "use cache";
  cacheLife("minutes");
  cacheTag("places");
  const params = new URLSearchParams({ city, page: String(page), page_size: "24" });
  if (category) params.set("category", category);
  return getJSON(`/places/?${params}`, EMPTY_PAGE);
}

export async function getPlace(slug: string): Promise<PlaceDetail | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("places", `place:${slug}`);
  return getJSON<PlaceDetail | null>(`/places/${encodeURIComponent(slug)}/`, null);
}

export async function getAllPlaceSlugs(): Promise<{ slug: string; updated: string | null }[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("places");
  const out: { slug: string; updated: string | null }[] = [];
  for (let page = 1; page <= 50; page++) {
    const data = await getJSON(`/places/?page=${page}&page_size=100`, EMPTY_PAGE);
    // Sample places are noindex, so keep them out of the sitemap too.
    out.push(
      ...data.results.filter((p) => !p.is_sample).map((p) => ({ slug: p.slug, updated: null })),
    );
    if (!data.next) break;
  }
  return out;
}

export interface LandingPage {
  city: string;
  city_name: string;
  category: string;
  category_name: string;
  /** Real (non-sample) approved places — decides indexing and the sitemap. */
  count: number;
  /** All approved places, samples included — decides what the UI links to. */
  total: number;
}

/** City × category pairs with real places — drives «کافه در تهران»-style pages and the sitemap. */
export async function getLandingPages(): Promise<LandingPage[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("places");
  return getJSON<LandingPage[]>("/seo/landing-pages/", []);
}
