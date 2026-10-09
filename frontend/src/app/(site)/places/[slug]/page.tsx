import { ArrowRightIcon, MessageCircleIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PlaceDetailView, type PlaceTab } from "@/components/places/place-detail-view";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { siteConfig } from "@/config/site";
import type { PlaceDetail } from "@/lib/api/types";
import { getPlace } from "@/lib/server/public-api";

type Params = Promise<{ slug: string }>;
type Search = Promise<{ tab?: string }>;

const TABS: PlaceTab[] = ["about", "menu", "activities", "hours"];

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const place = await getPlace(decodeURIComponent(slug));
  if (!place) return { title: "مکان پیدا نشد" };
  const title = `${place.name} — ${place.category.name} در ${place.city.name}`;
  const description =
    place.short_description ||
    `${place.name}، ${place.category.name} در ${place.city.name}: منو، قیمت‌ها، ساعت کاری، آدرس و نظر کاربران.`;
  return {
    title,
    description,
    alternates: { canonical: `/places/${place.slug}` },
    openGraph: {
      title,
      description,
      type: "website",
      images: place.cover ? [{ url: place.cover, alt: place.name }] : undefined,
    },
    // Sample data must never be indexed as if it were a real business.
    robots: place.is_sample ? { index: false, follow: true } : undefined,
  };
}

/** schema.org structured data so search engines understand the business. */
function jsonLd(place: PlaceDetail) {
  const type =
    place.category.kind === "food"
      ? place.category.slug.includes("cafe")
        ? "CafeOrCoffeeShop"
        : "Restaurant"
      : "LocalBusiness";
  const data: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": type,
    name: place.name,
    description: place.short_description || undefined,
    image: place.cover || undefined,
    telephone: place.phone || undefined,
    url: `${siteConfig.url}/places/${place.slug}`,
    address: {
      "@type": "PostalAddress",
      streetAddress: place.address,
      addressLocality: place.city.name,
      addressRegion: place.province,
      addressCountry: "IR",
    },
    priceRange: "$".repeat(place.price_level),
  };
  if (place.latitude != null && place.longitude != null) {
    data.geo = { "@type": "GeoCoordinates", latitude: place.latitude, longitude: place.longitude };
  }
  if (place.user_rating_count) {
    data.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: place.user_rating_avg,
      reviewCount: place.user_rating_count,
    };
  }
  // Escape "<" so the JSON can't close the script tag.
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export default function PlacePage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Search;
}) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <Suspense fallback={<PlaceSkeleton />}>
        <PlaceContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function PlaceContent({ params, searchParams }: { params: Params; searchParams: Search }) {
  const [{ slug }, { tab }] = await Promise.all([params, searchParams]);
  const place = await getPlace(decodeURIComponent(slug));
  if (!place) notFound();
  const initialTab = TABS.includes(tab as PlaceTab) ? (tab as PlaceTab) : "about";

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(place) }} />
      <Link
        href={`/city/${place.city.slug}`}
        className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowRightIcon className="size-4" /> مکان‌های {place.city.name}
      </Link>
      <div className="overflow-hidden rounded-3xl border border-border bg-card shadow-soft">
        <PlaceDetailView place={place} initialTab={initialTab} />
      </div>
      <div className="mt-6 flex flex-col items-center gap-3 rounded-2xl bg-secondary/60 p-6 text-center">
        <p className="leading-7">
          می‌خواهی {place.name} را در برنامه‌ی سفرت بگذاری یا جای مشابهی پیدا کنی؟
        </p>
        <Button asChild>
          <Link
            href={`/chat?q=${encodeURIComponent(`جاهایی شبیه ${place.name} در ${place.city.name} پیشنهاد بده`)}`}
          >
            <MessageCircleIcon data-icon="inline-start" /> از دستیار بپرس
          </Link>
        </Button>
      </div>
    </>
  );
}

function PlaceSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="در حال بارگذاری">
      <Skeleton className="aspect-[16/9] w-full rounded-3xl" />
      <Skeleton className="h-8 w-1/2" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}
