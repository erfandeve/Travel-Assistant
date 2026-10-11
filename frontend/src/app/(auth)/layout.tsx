import { CalendarRangeIcon, CoffeeIcon, ShieldCheckIcon } from "lucide-react";
import Image from "next/image";

import authImage from "@/assets/brand/fyndo-auth.webp";
import { Logo, LogoMark } from "@/components/layout/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { siteConfig } from "@/config/site";

const POINTS = [
  { icon: CoffeeIcon, text: "بهترین کافه‌ها و رستوران‌ها با منو و قیمت" },
  { icon: CalendarRangeIcon, text: "برنامه‌ی سفر روزبه‌روز با بودجه‌ی تو" },
  { icon: ShieldCheckIcon, text: "فقط مکان‌های واقعی و بررسی‌شده" },
];

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_minmax(0,560px)]">
      {/* Brand panel (start side = right in RTL) */}
      <aside
        className="relative hidden overflow-hidden lg:block"
        aria-label={`معرفی ${siteConfig.name}`}
      >
        <Image
          src={authImage}
          alt={`${siteConfig.name} — مسافر و ربات دستیار فایندو در حال کشف شهر`}
          fill
          priority
          placeholder="blur"
          sizes="55vw"
          className="object-cover object-[50%_35%]"
        />
        {/* Legibility gradient: transparent at the top (keeps the cards visible), dark at the bottom */}
        <div
          aria-hidden
          className="absolute inset-0 bg-gradient-to-t from-[oklch(0.18_0.04_250)] via-[oklch(0.18_0.04_250/0.35)] to-transparent"
        />
        <div className="relative flex h-full flex-col justify-end gap-6 p-10 text-white xl:p-14">
          <div className="flex items-center gap-3">
            <LogoMark className="size-12 drop-shadow-lg" />
            <div>
              <p className="text-3xl font-extrabold">{siteConfig.name}</p>
              <p className="text-sm font-semibold tracking-wide text-white/75" lang="en" dir="ltr">
                {siteConfig.nameEn}
              </p>
            </div>
          </div>
          <p className="text-4xl leading-[1.5] font-extrabold text-balance drop-shadow-sm">
            {siteConfig.slogan}.
          </p>
          <ul className="space-y-2.5">
            {POINTS.map((p) => (
              <li key={p.text} className="flex items-center gap-2.5 text-base text-white/90">
                <span className="flex size-8 items-center justify-center rounded-lg bg-white/15 backdrop-blur">
                  <p.icon className="size-4" aria-hidden />
                </span>
                {p.text}
              </li>
            ))}
          </ul>
        </div>
      </aside>

      <div className="relative flex flex-col">
        <div
          aria-hidden
          className="pointer-events-none absolute end-0 -top-32 -z-10 size-96 rounded-full bg-brand-gradient opacity-20 blur-3xl"
        />
        <div className="flex items-center justify-between p-4 sm:p-6">
          <Logo showLatin />
          <ThemeToggle />
        </div>
        {/* On small screens the photo becomes a compact banner above the form. */}
        <div className="relative mx-4 mb-2 h-36 overflow-hidden rounded-3xl shadow-soft sm:mx-8 lg:hidden">
          <Image
            src={authImage}
            alt=""
            fill
            priority
            placeholder="blur"
            sizes="100vw"
            className="object-cover object-[50%_30%]"
          />
          <div
            aria-hidden
            className="absolute inset-0 bg-gradient-to-t from-black/55 to-transparent"
          />
          <p className="absolute start-4 bottom-3 text-lg font-bold text-white">
            {siteConfig.slogan}
          </p>
        </div>
        <main id="main" className="flex flex-1 items-center justify-center px-4 pt-6 pb-12 sm:px-8">
          <div className="w-full max-w-md">{children}</div>
        </main>
      </div>
    </div>
  );
}
