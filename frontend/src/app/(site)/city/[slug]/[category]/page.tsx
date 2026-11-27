import { MapPinIcon, MessageCircleIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PlaceCard } from "@/components/blocks/place-card";
import { EmptyState } from "@/components/common/empty-state";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { FaqList } from "@/components/seo/faq-list";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { siteConfig } from "@/config/site";
import type { Category, CategoryKind, City, PlaceCard as PlaceCardData } from "@/lib/api/types";
import { formatToman, toFaDigits } from "@/lib/format";
import { getCategories, getCity, getCityPlaces, getLandingPages } from "@/lib/server/public-api";
import { absoluteUrl, JsonLd, landingPath } from "@/lib/seo";
import { cn } from "@/lib/utils";

type Params = Promise<{ slug: string; category: string }>;
type Search = Promise<{ page?: string }>;

const PAGE_SIZE = 24;

/** What people care about per kind — used in titles, intros and FAQ answers. */
const KIND_COPY: Record<CategoryKind, { focus: string; ask: string }> = {
  food: { focus: "منو، قیمت غذا، ساعت کاری و نظر مشتری‌ها", ask: "دنج و خوش‌قیمت" },
  entertainment: { focus: "قیمت بلیت، سانس‌ها، ساعت کاری و امتیاز", ask: "هیجانی برای جمع دوستان" },
  lodging: { focus: "قیمت اتاق، امکانات، موقعیت و امتیاز مهمان‌ها", ask: "تمیز و نزدیک مرکز شهر" },
  shopping: { focus: "محصولات، قیمت‌ها، آدرس و ساعت کاری", ask: "با تنوع و قیمت مناسب" },
  nature: { focus: "مسیر دسترسی، بهترین زمان بازدید و امکانات", ask: "خلوت و دیدنی" },
  culture: { focus: "ساعت بازدید، قیمت بلیت و تاریخچه", ask: "دیدنی و کمتر شناخته‌شده" },
};

async function resolve(slug: string, categorySlug: string) {
  const [city, categories] = await Promise.all([getCity(slug), getCategories()]);
  const category = categories.find((c) => c.slug === categorySlug && c.is_active !== false);
  return { city, category, categories };
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Search;
}): Promise<Metadata> {
  const [{ slug, category: categorySlug }, { page }] = await Promise.all([params, searchParams]);
  const { city, category } = await resolve(slug, categorySlug);
  if (!city || !category) return { title: "صفحه پیدا نشد" };
  const landing = (await getLandingPages()).find(
    (l) => l.city === city.slug && l.category === category.slug,
  );
  const copy = KIND_COPY[category.kind] ?? KIND_COPY.food;
  const heading = `${category.name} در ${city.name}`;
  const count = landing?.count ?? 0;
  const title = `${heading} | بهترین‌ها با قیمت و امتیاز`;
  const description = `${heading}: ${count ? `${toFaDigits(count)} مکان تأییدشده` : "مکان‌های تأییدشده"} با ${copy.focus}. بهترین گزینه‌ها را در ${siteConfig.name} مقایسه کن یا از دستیار هوشمند بپرس.`;
  const path = landingPath(city.slug, category.slug);
  return {
    title,
    description,
    keywords: [heading, `بهترین ${category.name} ${city.name}`, `${category.name} ${city.name}`],
    alternates: { canonical: Number(page) > 1 ? `${path}?page=${page}` : path },
    // Empty combinations stay reachable for visitors but out of the index (thin content).
    robots: count ? undefined : { index: false, follow: true },
    openGraph: { title: heading, description, type: "website", url: absoluteUrl(path) },
  };
}

export default function LandingPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: Search;
}) {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6">
      <Suspense fallback={<LandingSkeleton />}>
        <LandingContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function LandingContent({ params, searchParams }: { params: Params; searchParams: Search }) {
  const [{ slug, category: categorySlug }, search] = await Promise.all([params, searchParams]);
  const { city, category, categories } = await resolve(slug, categorySlug);
  if (!city || !category) notFound();
  const page = Math.max(1, Number(search.page) || 1);
  const [data, landings] = await Promise.all([
    getCityPlaces(city.slug, category.slug, page),
    getLandingPages(),
  ]);
  const inCity = new Map(
    landings.filter((l) => l.city === city.slug).map((l) => [l.category, l.total]),
  );
  const parent = categories.find((c) => c.slug === category.parent || c.id === category.parent);
  const children = categories.filter(
    (c) => (c.parent === category.id || c.parent === category.slug) && inCity.has(c.slug),
  );
  const siblings = categories.filter(
    (c) => c.kind === category.kind && c.slug !== category.slug && inCity.has(c.slug),
  );
  const otherCities = landings.filter((l) => l.category === category.slug && l.city !== city.slug);
  const pages = Math.ceil(data.count / PAGE_SIZE);
  const heading = `${category.name} در ${city.name}`;
  const path = landingPath(city.slug, category.slug);
  const copy = KIND_COPY[category.kind] ?? KIND_COPY.food;
  const ask = `بهترین ${category.name} ${copy.ask} در ${city.name} کجاست؟`;

  return (
    <>
      <Breadcrumbs
        items={[
          { name: city.name, path: `/city/${city.slug}` },
          ...(parent && inCity.has(parent.slug)
            ? [{ name: parent.name, path: landingPath(city.slug, parent.slug) }]
            : []),
          { name: category.name, path },
        ]}
      />
      {data.results.length > 0 && <ItemListLd places={data.results} heading={heading} />}

      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-3xl space-y-3">
          <h1 className="text-3xl font-extrabold sm:text-4xl">{heading}</h1>
          <p className="leading-8 text-muted-foreground">
            {data.count ? `${toFaDigits(data.count)} مکان تأییدشده، مرتب‌شده بر اساس امتیاز. ` : ""}
            {category.description ||
              `فهرست گزینه‌های ${category.name} در ${city.name} با ${copy.focus}. اطلاعات هر مکان را صاحب کسب‌وکار ثبت کرده و تیم ${siteConfig.name} بررسی کرده است.`}
          </p>
        </div>
        <Button asChild size="lg">
          <Link href={`/chat?q=${encodeURIComponent(ask)}`}>
            <MessageCircleIcon data-icon="inline-start" /> از {siteConfig.name} بپرس
          </Link>
        </Button>
      </header>

      {(children.length > 0 || siblings.length > 0) && (
        <nav
          aria-label={`دسته‌های مرتبط در ${city.name}`}
          className="-mx-4 mb-8 flex scrollbar-thin gap-2 overflow-x-auto px-4 pb-1"
        >
          {[...children, ...siblings.filter((s) => !children.includes(s))].map((c) => (
            <CategoryChip key={c.slug} city={city} category={c} count={inCity.get(c.slug)} />
          ))}
        </nav>
      )}

      {data.results.length === 0 ? (
        <EmptyState
          icon={MapPinIcon}
          title={`هنوز در دسته‌ی ${category.name} در ${city.name} مکان تأییدشده‌ای نداریم`}
          description="به‌زودی اضافه می‌شود. می‌توانید مکان‌های دیگر این شهر را ببینید یا کسب‌وکار خودتان را ثبت کنید."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button asChild variant="outline">
                <Link href={`/city/${city.slug}`}>همه‌ی مکان‌های {city.name}</Link>
              </Button>
              <Button asChild>
                <Link href="/business/register">ثبت کسب‌وکار</Link>
              </Button>
            </div>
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
              href={p > 1 ? `${path}?page=${p}` : path}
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

      {page === 1 && data.results.length > 0 && (
        <div className="mt-14 max-w-3xl">
          <FaqList faqs={buildFaqs(city, category, data.results, data.count)} />
        </div>
      )}

      {otherCities.length > 0 && (
        <section aria-labelledby="other-cities" className="mt-12">
          <h2 id="other-cities" className="mb-3 text-lg font-bold">
            {category.name} در شهرهای دیگر
          </h2>
          <ul className="flex flex-wrap gap-2">
            {otherCities.slice(0, 12).map((l) => (
              <li key={l.city}>
                <Link
                  href={landingPath(l.city, l.category)}
                  className="inline-block rounded-full border border-border bg-card px-4 py-1.5 text-sm hover:border-primary/50"
                >
                  {l.category_name} در {l.city_name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function CategoryChip({
  city,
  category,
  count,
}: {
  city: City;
  category: Category;
  count?: number;
}) {
  return (
    <Link
      href={landingPath(city.slug, category.slug)}
      className="shrink-0 rounded-full border border-border bg-card px-4 py-1.5 text-sm transition-colors hover:border-primary/50"
    >
      {category.name} در {city.name}
      {count ? <span className="ms-1.5 text-muted-foreground">({toFaDigits(count)})</span> : null}
    </Link>
  );
}

/** FAQ answers come from the listed places themselves, so they are always accurate. */
function buildFaqs(city: City, category: Category, places: PlaceCardData[], count: number) {
  const top = places.slice(0, 3).map((p) => p.name);
  const costs = places.map((p) => p.avg_cost_per_person).filter((c) => c > 0);
  const cheapest = [...places]
    .filter((p) => p.avg_cost_per_person > 0)
    .sort((a, b) => a.avg_cost_per_person - b.avg_cost_per_person)[0];
  const faqs = [
    {
      q: `بهترین ${category.name} در ${city.name} کدام است؟`,
      a: `بر اساس امتیاز کاربران و بررسی تیم ${siteConfig.name}، ${top.join("، ")} از بهترین گزینه‌های ${category.name} در ${city.name} هستند. برای پیشنهاد متناسب با سلیقه و بودجه‌ات از دستیار هوشمند ${siteConfig.name} بپرس.`,
    },
    {
      q: `چند مکان در دسته‌ی ${category.name} در ${city.name} در ${siteConfig.name} ثبت شده است؟`,
      a: `در حال حاضر ${toFaDigits(count)} مکان تأییدشده در دسته‌ی ${category.name} در ${city.name} با اطلاعات ساعت کاری، آدرس و قیمت در ${siteConfig.name} وجود دارد.`,
    },
  ];
  if (costs.length >= 2) {
    const min = Math.min(...costs);
    const max = Math.max(...costs);
    faqs.push({
      q: `هزینه‌ی ${category.name} در ${city.name} برای هر نفر چقدر است؟`,
      a: `میانگین هزینه‌ی هر نفر در گزینه‌های ${category.name} در ${city.name} بین ${formatToman(min)} تا ${formatToman(max)} است${cheapest ? ` و ${cheapest.name} از گزینه‌های اقتصادی‌تر است` : ""}.`,
    });
  }
  const openNow = places.filter((p) => p.is_open_now).map((p) => p.name);
  if (openNow.length) {
    faqs.push({
      q: `کدام گزینه‌های ${category.name} در ${city.name} الان باز است؟`,
      a: `طبق ساعت کاری ثبت‌شده، ${openNow.slice(0, 4).join("، ")} در این لحظه باز هستند. ساعت دقیق هر مکان در صفحه‌ی خودش آمده است.`,
    });
  }
  return faqs;
}

function ItemListLd({ places, heading }: { places: PlaceCardData[]; heading: string }) {
  return (
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: heading,
        itemListElement: places.map((p, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: p.name,
          url: absoluteUrl(`/places/${encodeURIComponent(p.slug)}`),
        })),
      }}
    />
  );
}

function LandingSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="در حال بارگذاری">
      <Skeleton className="h-5 w-1/4" />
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
