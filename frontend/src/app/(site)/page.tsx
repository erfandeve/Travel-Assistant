import {
  ArrowLeftIcon,
  CalendarRangeIcon,
  CompassIcon,
  CoffeeIcon,
  MessageCircleIcon,
  ShieldCheckIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  StoreIcon,
} from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";

import heroImage from "@/assets/brand/jaajoo-hero.webp";
import {
  BusinessCta,
  CityTiles,
  FeaturedPlaces,
  HowItWorks,
  SectionSkeleton,
} from "@/components/home/sections";
import { Button } from "@/components/ui/button";
import { toFaDigits } from "@/lib/format";
import { FaqList } from "@/components/seo/faq-list";
import { brandFaqs } from "@/config/faqs";
import { siteConfig } from "@/config/site";
import { getLandingPages } from "@/lib/server/public-api";
import { JsonLd, landingPath, siteBase } from "@/lib/seo";

export const metadata: Metadata = {
  // The root title template would append the brand twice, so the home page sets an absolute one.
  title: { absolute: `${siteConfig.name} (${siteConfig.nameEn}) | ${siteConfig.tagline}` },
  alternates: { canonical: "/" },
};

const SAMPLE_PROMPTS = [
  "می‌خوام سه روز برم گرگان، ۱۰ میلیون تومان بودجه دارم؛ بیشتر تفریح تا غذا",
  "تهران زندگی می‌کنم، دلم برگر می‌خواد، کجاها خوبه؟",
  "یه کافه‌ی دنج برای کار کردن توی تهران معرفی کن",
  "برای آخر هفته با بچه‌ها توی گرگان چه تفریحی هست؟",
];

const FEATURES = [
  { icon: CompassIcon, title: "کشف مکان‌های خاص", text: "جاهایی که شاید نشناسی" },
  { icon: CoffeeIcon, title: "کافه و رستوران", text: "با قیمت، منو و نظر کاربران" },
  { icon: CalendarRangeIcon, title: "برنامه‌ریزی سفر", text: "روزبه‌روز با بودجه‌ی تو" },
  { icon: SlidersHorizontalIcon, title: "سفارشی‌سازی", text: "بر اساس سلیقه‌ی خودت" },
];

/** schema.org Organization + WebSite with alternate spellings so «جاجو», «Jaajoo» and «jajoo» resolve. */
function BrandJsonLd() {
  const url = siteBase;
  const { instagram, telegram } = siteConfig.contact;
  const sameAs = [
    instagram && `https://instagram.com/${instagram}`,
    telegram && `https://t.me/${telegram}`,
  ].filter(Boolean);
  return (
    <JsonLd
      data={{
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "Organization",
            "@id": `${url}/#organization`,
            name: siteConfig.name,
            alternateName: [...siteConfig.alternateNames],
            url,
            logo: `${url}/brand/jaajoo-logo.png`,
            slogan: siteConfig.slogan,
            description: siteConfig.description,
            ...(sameAs.length ? { sameAs } : {}),
          },
          {
            "@type": "WebSite",
            "@id": `${url}/#website`,
            name: siteConfig.name,
            alternateName: [siteConfig.nameEn, `${siteConfig.name} — ${siteConfig.tagline}`],
            url,
            inLanguage: "fa-IR",
            publisher: { "@id": `${url}/#organization` },
          },
          {
            "@type": "SoftwareApplication",
            name: `${siteConfig.name} (${siteConfig.nameEn})`,
            applicationCategory: "TravelApplication",
            operatingSystem: "Web",
            description: siteConfig.description,
            offers: { "@type": "Offer", price: "0", priceCurrency: "IRR" },
          },
        ],
      }}
    />
  );
}

export default function HomePage() {
  return (
    <>
      <BrandJsonLd />
      <Hero />
      <AskSection />
      <Suspense fallback={<SectionSkeleton />}>
        <FeaturedPlaces />
      </Suspense>
      <HowItWorks />
      <Suspense fallback={null}>
        <CityTiles />
      </Suspense>
      <Suspense fallback={null}>
        <PopularSearches />
      </Suspense>
      <BrandIntro />
      <BusinessCta />
    </>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden" aria-labelledby="hero-title">
      {/* Soft brand glow behind everything */}
      <div
        aria-hidden
        className="pointer-events-none absolute start-1/2 -top-48 -z-10 h-[40rem] w-[70rem] -translate-x-1/2 rounded-full bg-brand-gradient opacity-25 blur-3xl rtl:translate-x-1/2 dark:opacity-20"
      />
      <div className="mx-auto grid w-full max-w-7xl items-center gap-10 px-4 pt-10 pb-16 sm:px-6 lg:grid-cols-[1fr_1.05fr] lg:gap-14 lg:pt-16 lg:pb-24">
        {/* Copy (start side = right in RTL) */}
        <div className="flex flex-col items-start gap-6 text-start">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-card/80 px-3.5 py-1.5 text-sm font-medium shadow-soft backdrop-blur">
            <SparklesIcon className="size-4 text-primary" aria-hidden />
            {siteConfig.tagline}
          </span>

          <h1 id="hero-title" className="space-y-3 font-extrabold tracking-tight">
            <span className="flex items-baseline gap-3">
              <span className="text-brand-gradient text-5xl leading-tight sm:text-6xl lg:text-7xl">
                {siteConfig.name}
              </span>
              <span
                className="text-2xl font-bold text-muted-foreground sm:text-3xl"
                lang="en"
                dir="ltr"
              >
                {siteConfig.nameEn}
              </span>
            </span>
            <span className="block text-3xl leading-[1.5] text-balance sm:text-4xl">
              {siteConfig.slogan}.
            </span>
          </h1>

          <p className="max-w-xl text-lg leading-9 text-pretty text-muted-foreground">
            بهترین کافه‌ها، رستوران‌ها، اتاق فرارها، هتل‌ها، تفریحات و جاذبه‌های هر شهر را با قیمت و
            امتیاز واقعی پیدا کن، یا بگو چند روز و چقدر بودجه داری تا {siteConfig.name} برنامه‌ی
            سفرت را روزبه‌روز بچیند.
          </p>

          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg" className="h-12 rounded-xl px-6 text-base shadow-lift">
              <Link href="/chat">
                <MessageCircleIcon data-icon="inline-start" />
                شروع گفتگو با جاجو
                <ArrowLeftIcon data-icon="inline-end" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="h-12 rounded-xl px-5 text-base">
              <Link href="/business/register">
                <StoreIcon data-icon="inline-start" /> ثبت کسب‌وکار
              </Link>
            </Button>
          </div>

          <ul
            className="grid w-full max-w-xl grid-cols-2 gap-3 sm:grid-cols-4"
            aria-label="امکانات جاجو"
          >
            {FEATURES.map((f) => (
              <li
                key={f.title}
                className="flex flex-col items-center gap-1.5 rounded-2xl border border-border/70 bg-card/70 p-3 text-center backdrop-blur"
              >
                <f.icon className="size-5 text-primary" aria-hidden />
                <span className="text-sm font-semibold">{f.title}</span>
                <span className="text-[11px] leading-4 text-muted-foreground">{f.text}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Visual (end side = left in RTL) */}
        <div className="relative mx-auto w-full max-w-xl lg:max-w-none">
          <div
            aria-hidden
            className="absolute -inset-4 -z-10 rounded-[2.5rem] bg-brand-gradient opacity-40 blur-2xl"
          />
          <figure className="relative animate-float-soft overflow-hidden rounded-[2rem] border border-white/60 ring-1 shadow-lift ring-black/5 dark:border-white/10">
            <Image
              src={heroImage}
              alt={`${siteConfig.name} (${siteConfig.nameEn}) — ${siteConfig.sloganEn}: پیدا کردن هتل، کافه، جاذبه‌های گردشگری و فعالیت‌های تفریحی با اپ جاجو`}
              priority
              placeholder="blur"
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="h-auto w-full"
            />
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/45 to-transparent"
            />
            <figcaption className="absolute start-4 bottom-4 inline-flex items-center gap-2 rounded-full bg-background/90 px-3.5 py-2 text-sm font-semibold shadow-soft backdrop-blur">
              <ShieldCheckIcon className="size-4 text-success" aria-hidden />
              فقط مکان‌های واقعی و بررسی‌شده
            </figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}

function AskSection() {
  return (
    <section aria-labelledby="ask-title" className="mx-auto w-full max-w-7xl px-4 pb-6 sm:px-6">
      <h2 id="ask-title" className="mb-4 text-lg font-bold">
        از جاجو بپرس…
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-label="نمونه سؤال‌ها">
        {SAMPLE_PROMPTS.map((prompt) => (
          <li key={prompt}>
            <Link
              href={`/chat?q=${encodeURIComponent(prompt)}`}
              className="flex h-full items-start gap-2 rounded-2xl border border-border bg-card p-4 text-start text-sm leading-7 shadow-soft transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lift"
            >
              <MessageCircleIcon className="mt-1.5 size-4 shrink-0 text-primary" aria-hidden />«
              {prompt}»
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** «کافه در تهران»-style internal links, straight from the places that exist. */
async function PopularSearches() {
  const landings = (await getLandingPages()).slice(0, 24);
  if (!landings.length) return null;
  return (
    <section
      aria-labelledby="popular-title"
      className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6"
    >
      <h2 id="popular-title" className="mb-2 text-2xl font-bold">
        کجا بریم؟ جست‌وجوهای پرطرفدار
      </h2>
      <p className="mb-5 text-muted-foreground">
        بهترین‌های هر دسته در هر شهر، با قیمت، منو و امتیاز.
      </p>
      <ul className="flex flex-wrap gap-2">
        {landings.map((l) => (
          <li key={`${l.city}-${l.category}`}>
            <Link
              href={landingPath(l.city, l.category)}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-sm shadow-soft transition-colors hover:border-primary/50"
            >
              {l.category_name} در {l.city_name}
              <span className="text-xs text-muted-foreground">({toFaDigits(l.total)})</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function BrandIntro() {
  return (
    <section
      aria-labelledby="brand-intro-title"
      className="mx-auto grid w-full max-w-7xl gap-8 px-4 py-12 sm:px-6 lg:grid-cols-[1fr_1.2fr]"
    >
      <div className="space-y-4">
        <h2 id="brand-intro-title" className="text-2xl font-bold">
          {siteConfig.name} چیست؟
        </h2>
        <p className="leading-8 text-muted-foreground">
          {siteConfig.name} ({siteConfig.nameEn}) دستیار هوشمند پیدا کردن جاست. به‌جای گشتن بین
          پیج‌ها و نقشه‌ها، فقط بگو چه می‌خواهی، مثلاً «کافه‌ی دنج در تهران» یا «اتاق فرار ترسناک
          برای جمع دوستان»، تا {siteConfig.name} از بین مکان‌های واقعی و بررسی‌شده بهترین‌ها را با
          قیمت و ساعت کاری نشانت بدهد.
        </p>
        <p className="text-sm">
          <Link href="/about" className="font-medium text-primary hover:underline">
            بیشتر درباره‌ی {siteConfig.name}
          </Link>
          {" · "}
          <Link href="/faq" className="font-medium text-primary hover:underline">
            همه‌ی سؤال‌ها
          </Link>
        </p>
      </div>
      <FaqList faqs={brandFaqs.slice(0, 4)} id="home-faq" />
    </section>
  );
}
