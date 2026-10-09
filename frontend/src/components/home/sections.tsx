import {
  ArrowLeftIcon,
  BotIcon,
  MapPinIcon,
  MessageCircleIcon,
  StoreIcon,
  WalletIcon,
} from "lucide-react";
import Link from "next/link";

import { PlaceCard } from "@/components/blocks/place-card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toFaDigits } from "@/lib/format";
import { getCitiesWithPlaces, getFeaturedPlaces } from "@/lib/server/public-api";

export async function FeaturedPlaces() {
  const places = await getFeaturedPlaces();
  if (!places.length) return null;
  return (
    <section
      aria-labelledby="featured-title"
      className="mx-auto w-full max-w-7xl px-4 py-14 sm:px-6"
    >
      <div className="mb-6 flex items-end justify-between gap-4">
        <div className="space-y-1">
          <h2 id="featured-title" className="text-2xl font-bold">
            مکان‌های ویژه
          </h2>
          <p className="text-muted-foreground">منتخب تیم ما از بهترین‌های هر شهر</p>
        </div>
      </div>
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {places.map((place) => (
          <li key={place.id} className="flex">
            <PlaceCard place={place} className="w-full" />
          </li>
        ))}
      </ul>
    </section>
  );
}

export async function CityTiles() {
  const cities = await getCitiesWithPlaces();
  if (!cities.length) return null;
  return (
    <section aria-labelledby="cities-title" className="mx-auto w-full max-w-7xl px-4 py-14 sm:px-6">
      <h2 id="cities-title" className="mb-6 text-2xl font-bold">
        شهرها را مرور کنید
      </h2>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cities.map((city) => (
          <li key={city.slug}>
            <Link
              href={`/city/${city.slug}`}
              className="group flex items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5 shadow-soft transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lift"
            >
              <span className="flex items-center gap-3">
                <span className="flex size-11 items-center justify-center rounded-xl bg-secondary text-primary">
                  <MapPinIcon className="size-5" aria-hidden />
                </span>
                <span>
                  <span className="block text-lg font-bold">{city.name}</span>
                  <span className="text-sm text-muted-foreground">
                    {city.province_name} · {toFaDigits(city.place_count ?? 0)} مکان
                  </span>
                </span>
              </span>
              <ArrowLeftIcon
                className="size-5 text-muted-foreground transition-transform group-hover:-translate-x-1"
                aria-hidden
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function SectionSkeleton() {
  return (
    <div
      className="mx-auto grid w-full max-w-7xl gap-5 px-4 py-14 sm:grid-cols-2 sm:px-6 lg:grid-cols-4"
      aria-hidden
    >
      {Array.from({ length: 4 }).map((_, i) => (
        <Skeleton key={i} className="h-80 rounded-2xl" />
      ))}
    </div>
  );
}

const STEPS = [
  {
    icon: MessageCircleIcon,
    title: "بگو چه می‌خواهی",
    text: "شهر، بودجه، تعداد روز و حال‌وهوای سفرت را به زبان خودت بنویس.",
  },
  {
    icon: BotIcon,
    title: "دستیار جستجو می‌کند",
    text: "فقط بین مکان‌های واقعی و بررسی‌شده، با منو، قیمت و ساعت کاری.",
  },
  {
    icon: WalletIcon,
    title: "برنامه با بودجه‌ی تو",
    text: "برنامه‌ی روزبه‌روز با هزینه‌ی هر بخش و جمعی که از بودجه‌ات بیشتر نمی‌شود.",
  },
];

export function HowItWorks() {
  return (
    <section aria-labelledby="how-title" className="border-y border-border/60 bg-muted/40">
      <div className="mx-auto w-full max-w-7xl px-4 py-14 sm:px-6">
        <h2 id="how-title" className="mb-8 text-center text-2xl font-bold">
          چطور کار می‌کند؟
        </h2>
        <ol className="grid gap-5 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="rounded-2xl border border-border bg-card p-6 shadow-soft">
              <span className="mb-4 flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <s.icon className="size-5" aria-hidden />
              </span>
              <h3 className="mb-1 font-bold">
                {toFaDigits(i + 1)}. {s.title}
              </h3>
              <p className="leading-7 text-muted-foreground">{s.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function BusinessCta() {
  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-14 sm:px-6">
      <div className="flex flex-col items-start gap-5 rounded-3xl bg-primary p-8 text-primary-foreground sm:flex-row sm:items-center sm:justify-between sm:p-10">
        <div className="space-y-2">
          <h2 className="text-2xl font-bold">صاحب کسب‌وکار هستید؟</h2>
          <p className="max-w-xl leading-8 text-primary-foreground/85">
            رستوران، کافه یا مرکز تفریحی‌تان را رایگان ثبت کنید تا دستیار هوشمند آن را به مسافران و
            مشتریان مناسب پیشنهاد دهد.
          </p>
        </div>
        <Button asChild size="lg" variant="secondary" className="h-12 shrink-0 px-6">
          <Link href="/business/register">
            <StoreIcon data-icon="inline-start" /> ثبت کسب‌وکار من
          </Link>
        </Button>
      </div>
    </section>
  );
}
