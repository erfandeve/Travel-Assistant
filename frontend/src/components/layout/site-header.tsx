import { StoreIcon } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

import { Logo } from "./logo";
import { MobileNav } from "./mobile-nav";
import { MAIN_NAV } from "./nav-links";
import { ThemeToggle } from "./theme-toggle";
import { UserMenu } from "./user-menu";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur-xl supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex h-(--header-height) max-w-7xl items-center gap-2 px-4 sm:gap-3 sm:px-6">
        <MobileNav />
        <Logo />
        <nav aria-label="ناوبری اصلی" className="ms-6 hidden items-center gap-1 md:flex">
          {MAIN_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="ms-auto flex items-center gap-1.5">
          <Button
            asChild
            variant="outline"
            size="lg"
            className="hidden border-saffron/60 bg-accent/60 text-accent-foreground hover:bg-accent sm:inline-flex"
          >
            <Link href="/register?type=business">
              <StoreIcon data-icon="inline-start" />
              ثبت کسب‌وکار من
            </Link>
          </Button>
          <ThemeToggle />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
