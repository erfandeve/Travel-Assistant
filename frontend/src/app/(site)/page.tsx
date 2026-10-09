import { ArrowLeftIcon, SparklesIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import {
  BusinessCta,
  CityTiles,
  FeaturedPlaces,
  HowItWorks,
  SectionSkeleton,
} from "@/components/home/sections";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site";

const SAMPLE_PROMPTS = [
  "می‌خوام سه روز برم گرگان، ۱۰ میلیون تومان بودجه دارم؛ بیشتر تفریح تا غذا",
  "تهران زندگی می‌کنم، دلم برگر می‌خواد، کجاها خوبه؟",
  "یه کافه‌ی دنج برای کار کردن توی تهران معرفی کن",
  "برای آخر هفته با بچه‌ها توی گرگان چه تفریحی هست؟",
];

export default function HomePage() {
  return (
    <>
      <Hero />
      <Suspense fallback={<SectionSkeleton />}>
        <FeaturedPlaces />
      </Suspense>
      <HowItWorks />
      <Suspense fallback={null}>
        <CityTiles />
      </Suspense>
      <BusinessCta />
    </>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -top-40 -z-10 h-[36rem] [background:radial-gradient(ellipse_at_top,color-mix(in_oklch,var(--primary)_18%,transparent),transparent_65%)]"
      />
      <div className="mx-auto flex max-w-4xl flex-col items-center gap-8 px-4 pt-16 pb-20 text-center sm:pt-24">
        <span className="inline-flex items-center gap-2 rounded-full border border-saffron/50 bg-accent/70 px-3.5 py-1.5 text-sm font-medium text-accent-foreground">
          <SparklesIcon className="size-4" aria-hidden />
          {siteConfig.tagline}
        </span>
        <h1 className="text-4xl leading-[1.45] font-extrabold tracking-tight text-balance sm:text-5xl sm:leading-[1.4]">
          بگو کجا می‌خوای بری،
          <br />
          <span className="text-primary">بقیه‌اش با ما.</span>
        </h1>
        <p className="max-w-2xl text-lg leading-9 text-pretty text-muted-foreground">
          برنامه‌ی روزبه‌روز سفر با بودجه‌ی خودت، یا بهترین رستوران‌ها و تفریحات نزدیکت — فقط با یک
          گفتگو. همه‌ی پیشنهادها از مکان‌های واقعی و بررسی‌شده می‌آیند.
        </p>
        <Button asChild size="lg" className="h-12 rounded-xl px-6 text-base shadow-lift">
          <Link href="/chat">
            شروع گفتگو
            <ArrowLeftIcon data-icon="inline-end" />
          </Link>
        </Button>
        <ul className="mt-4 grid w-full gap-3 sm:grid-cols-2" aria-label="نمونه سؤال‌ها">
          {SAMPLE_PROMPTS.map((prompt) => (
            <li key={prompt}>
              <Link
                href={`/chat?q=${encodeURIComponent(prompt)}`}
                className="flex h-full items-start rounded-2xl border border-border bg-card p-4 text-start text-sm leading-7 shadow-soft transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lift"
              >
                «{prompt}»
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
