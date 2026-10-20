import { MapPinIcon, MessageCircleIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PlaceCard } from "@/components/blocks/place-card";
import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { siteConfig } from "@/config/site";
import { toFaDigits } from "@/lib/format";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { getCategories, getCity, getCityPlaces, getLandingPages } from "@/lib/server/public-api";
import { landingPath } from "@/lib/seo";
import { cn } from "@/lib/utils";

type Params = Promise<{ slug: string }>;
type Search = Promise<{ category?: string; page?: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const city = await getCity(slug);
  if (!city) return { title: "شهر پیدا نشد" };
  const title = `بهترین رستوران‌ها، کافه‌ها و تفریحات ${city.name}`;
  return {
    title,
    description: `فهرست مکان‌های تأییدشده‌ی ${city.name} با منو، قیمت، ساعت کاری و امتیاز — و برنامه‌ریزی سفر به ${city.name} با دستیار هوشمند ${siteConfig.name}.`,
    alternates: { canonical: `/city/${city.slug}` },
    openGraph: { title, type: "website" },
  };
}

export default function CityPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Search;
}) {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6">
      <Suspense fallback={<CitySkeleton />}>
        <CityContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function CityContent({ params, searchParams }: { params: Params; searchParams: Search }) {
  const [{ slug }, search] = await Promise.all([params, searchParams]);
  const city = await getCity(slug);
  if (!city) notFound();
  const category = search.category ?? null;
  const page = Math.max(1, Number(search.page) || 1);
  const [categories, data, landings] = await Promise.all([
    getCategories(),
    getCityPlaces(city.slug, category, page),
    getLandingPages(),
  ]);
  const inCity = new Set(landings.filter((l) => l.city === city.slug).map((l) => l.category));
  // Root categories first, then sub-categories — each links to its own «X در شهر» page.
  const chips = [
    ...categories.filter((c) => !c.parent && inCity.has(c.slug)),
    ...categories.filter((c) => c.parent && inCity.has(c.slug)),
  ];
  const pages = Math.ceil(data.count / 24);
  const href = (cat: string | null, p = 1) => {
    const q = new URLSearchParams();
    if (cat) q.set("category", cat);
    if (p > 1) q.set("page", String(p));
    const qs = q.toString();
    return `/city/${city.slug}${qs ? `?${qs}` : ""}`;
  };

  return (
    <>
      <Breadcrumbs items={[{ name: `مکان‌های ${city.name}`, path: `/city/${city.slug}` }]} />
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <MapPinIcon className="size-4" aria-hidden /> {city.province_name}
          </p>
          <h1 className="text-3xl font-extrabold">
            بهترین کافه‌ها، رستوران‌ها و تفریحات {city.name}
          </h1>
          <p className="text-muted-foreground">
            {toFaDigits(data.count)} مکان{" "}
            {category
              ? `در «${categories.find((c) => c.slug === category)?.name ?? ""}»`
              : "تأییدشده"}{" "}
            · مرتب‌شده بر اساس امتیاز
          </p>
        </div>
        <Button asChild size="lg">
          <Link href={`/chat?q=${encodeURIComponent(`برای سفر به ${city.name} یه برنامه بچین`)}`}>
            <MessageCircleIcon data-icon="inline-start" /> برنامه‌ی سفر به {city.name}
          </Link>
        </Button>
      </header>

      <nav
        aria-label="فیلتر دسته‌بندی"
        className="-mx-4 mb-8 flex scrollbar-thin gap-2 overflow-x-auto px-4 pb-1"
      >
        {[{ slug: null as string | null, name: "همه" }, ...chips].map((c) => {
          const active = (c.slug ?? null) === category;
          return (
            <Link
              key={c.slug ?? "all"}
              href={c.slug ? landingPath(city.slug, c.slug) : href(null)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "shrink-0 rounded-full border px-4 py-1.5 text-sm transition-colors",
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card hover:border-primary/50",
              )}
            >
              {c.slug ? `${c.name} در ${city.name}` : c.name}
            </Link>
          );
        })}
      </nav>

      {data.results.length === 0 ? (
        <EmptyState
          icon={MapPinIcon}
          title="مکانی در این دسته پیدا نشد"
          description={`هنوز در این بخش برای ${city.name} مکان تأییدشده‌ای نداریم. دسته‌ی دیگری را امتحان کنید.`}
          action={
            <Button asChild variant="outline">
              <Link href={href(null)}>نمایش همه</Link>
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {data.results.map((place) => (
            <li key={place.id} className="flex">
              <PlaceCard place={place} className="w-full" />
            </li>
          ))}
        </ul>
      )}

      {pages > 1 && (
        <nav className="mt-8 flex justify-center gap-2" aria-label="صفحه‌بندی">
          {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
            <Link
              key={p}
              href={href(category, p)}
              aria-current={p === page ? "page" : undefined}
              className={cn(
                "flex size-10 items-center justify-center rounded-lg border",
                p === page ? "border-primary bg-primary text-primary-foreground" : "border-border",
              )}
            >
              {toFaDigits(p)}
            </Link>
          ))}
        </nav>
      )}
    </>
  );
}

function CitySkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="در حال بارگذاری">
      <Skeleton className="h-12 w-1/3" />
      <Skeleton className="h-9 w-full" />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-80 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}
