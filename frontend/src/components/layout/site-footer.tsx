import Link from "next/link";
import { Suspense } from "react";

import { siteConfig } from "@/config/site";
import { toFaDigits } from "@/lib/format";
import { getLandingPages } from "@/lib/server/public-api";
import { landingPath } from "@/lib/seo";

import { Logo } from "./logo";

const LINKS = [
  { href: "/chat", label: `گفتگو با ${siteConfig.name}` },
  { href: "/business/register", label: "ثبت کسب‌وکار" },
  { href: "/about", label: `درباره‌ی ${siteConfig.name}` },
  { href: "/faq", label: "سؤال‌های پرتکرار" },
  { href: "/contact", label: "تماس با ما" },
  { href: "/terms", label: "قوانین و مقررات" },
  { href: "/privacy", label: "حریم خصوصی" },
];

const linkClass = "text-muted-foreground hover:text-foreground";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-border/60 bg-muted/40">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1.2fr_1fr_1.4fr]">
        <div className="max-w-sm space-y-3">
          <Logo showLatin />
          <p className="text-sm font-semibold">{siteConfig.slogan}</p>
          <p className="text-sm leading-7 text-muted-foreground">{siteConfig.description}</p>
        </div>
        <nav aria-label={siteConfig.name} className="space-y-3">
          <h2 className="text-sm font-bold">{siteConfig.name}</h2>
          <ul className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm md:grid-cols-1">
            {LINKS.map((l) => (
              <li key={l.href}>
                <Link className={linkClass} href={l.href}>
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <Suspense fallback={null}>
          <PopularSearches />
        </Suspense>
      </div>
      <div className="border-t border-border/60 py-4 text-center text-xs text-muted-foreground">
        © {toFaDigits(1405)} {siteConfig.name} ({siteConfig.nameEn}) — {siteConfig.tagline}
      </div>
    </footer>
  );
}

/** Internal links to the busiest «X در شهر» pages — helps both visitors and crawlers find them. */
async function PopularSearches() {
  const landings = (await getLandingPages()).slice(0, 14);
  if (!landings.length) return null;
  return (
    <nav aria-labelledby="popular-searches" className="space-y-3">
      <h2 id="popular-searches" className="text-sm font-bold">
        جست‌وجوهای پرطرفدار
      </h2>
      <ul className="flex flex-wrap gap-2 text-sm">
        {landings.map((l) => (
          <li key={`${l.city}-${l.category}`}>
            <Link
              href={landingPath(l.city, l.category)}
              className="inline-block rounded-full border border-border bg-card px-3 py-1 text-muted-foreground hover:border-primary/50 hover:text-foreground"
            >
              {l.category_name} در {l.city_name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
