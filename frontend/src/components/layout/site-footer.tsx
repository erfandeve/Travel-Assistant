import Link from "next/link";

import { siteConfig } from "@/config/site";
import { toFaDigits } from "@/lib/format";

import { Logo } from "./logo";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-border/60 bg-muted/40">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-start sm:justify-between sm:px-6">
        <div className="max-w-sm space-y-3">
          <Logo />
          <p className="text-sm leading-7 text-muted-foreground">{siteConfig.description}</p>
        </div>
        <nav aria-label="پیوندهای پایین صفحه" className="grid grid-cols-2 gap-x-10 gap-y-2 text-sm">
          <Link className="text-muted-foreground hover:text-foreground" href="/chat">
            گفتگو با دستیار
          </Link>
          <Link
            className="text-muted-foreground hover:text-foreground"
            href="/register?type=business"
          >
            ثبت کسب‌وکار
          </Link>
          <Link className="text-muted-foreground hover:text-foreground" href="/city/tehran">
            مکان‌های تهران
          </Link>
          <Link className="text-muted-foreground hover:text-foreground" href="/city/gorgan">
            مکان‌های گرگان
          </Link>
        </nav>
      </div>
      <div className="border-t border-border/60 py-4 text-center text-xs text-muted-foreground">
        © {toFaDigits(1405)} {siteConfig.name}
      </div>
    </footer>
  );
}
