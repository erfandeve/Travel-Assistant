"use client";

import {
  BotIcon,
  FolderTreeIcon,
  InboxIcon,
  LayoutDashboardIcon,
  MailIcon,
  MapIcon,
  MenuIcon,
  MessagesSquareIcon,
  SettingsIcon,
  StoreIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState, type ReactNode } from "react";

import { Logo } from "@/components/layout/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { UserMenu } from "@/components/layout/user-menu";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const NAV: { href: string; label: string; icon: LucideIcon; exact?: boolean }[] = [
  { href: "/admin", label: "داشبورد", icon: LayoutDashboardIcon, exact: true },
  { href: "/admin/queue", label: "صف تأیید", icon: InboxIcon },
  { href: "/admin/places", label: "مکان‌ها", icon: StoreIcon },
  { href: "/admin/users", label: "کاربران", icon: UsersIcon },
  { href: "/admin/taxonomy", label: "دسته‌بندی‌ها و تگ‌ها", icon: FolderTreeIcon },
  { href: "/admin/geo", label: "استان‌ها و شهرها", icon: MapIcon },
  { href: "/admin/conversations", label: "گفتگوها", icon: MessagesSquareIcon },
  { href: "/admin/messages", label: "پیام‌های تماس", icon: MailIcon },
  { href: "/admin/settings", label: "تنظیمات", icon: SettingsIcon },
];

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <ul className="space-y-0.5">
      {NAV.map((item) => {
        const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors",
                active
                  ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
                  : "text-foreground/80 hover:bg-sidebar-accent/70",
              )}
            >
              <item.icon className={cn("size-4", active && "text-primary")} aria-hidden />
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function NavFallback() {
  return (
    <div className="space-y-2" aria-hidden>
      {NAV.map((n) => (
        <Skeleton key={n.href} className="h-9 w-full rounded-lg" />
      ))}
    </div>
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex min-h-dvh bg-background">
      <aside
        className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-e border-sidebar-border bg-sidebar lg:flex"
        aria-label="منوی مدیریت"
      >
        <div className="flex h-16 items-center gap-2 px-4">
          <Logo />
          <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[11px] font-semibold text-primary">
            مدیریت
          </span>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 pb-6">
          <Suspense fallback={<NavFallback />}>
            <NavLinks />
          </Suspense>
        </nav>
        <div className="border-t border-sidebar-border p-3 text-xs text-muted-foreground">
          <a
            href="/django-admin/"
            className="flex items-center gap-1.5 hover:text-foreground"
            target="_blank"
            rel="noopener"
          >
            <BotIcon className="size-3.5" /> پنل پشتیبان Django
          </a>
        </div>
      </aside>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="w-72 bg-sidebar p-0">
          <SheetTitle className="sr-only">منوی مدیریت</SheetTitle>
          <div className="flex h-16 items-center px-4">
            <Logo />
          </div>
          <nav className="px-3">
            <Suspense fallback={<NavFallback />}>
              <NavLinks onNavigate={() => setOpen(false)} />
            </Suspense>
          </nav>
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-border/60 bg-background/85 px-4 backdrop-blur sm:px-6">
          <Button
            variant="ghost"
            size="icon-lg"
            className="lg:hidden"
            onClick={() => setOpen(true)}
            aria-label="باز کردن منوی مدیریت"
          >
            <MenuIcon className="size-5" />
          </Button>
          <span className="font-semibold lg:hidden">پنل مدیریت</span>
          <div className="ms-auto flex items-center gap-1.5">
            <Button asChild variant="ghost" size="sm">
              <Link href="/">مشاهده‌ی سایت</Link>
            </Button>
            <ThemeToggle />
            <UserMenu />
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
          {children}
        </main>
      </div>
    </div>
  );
}
