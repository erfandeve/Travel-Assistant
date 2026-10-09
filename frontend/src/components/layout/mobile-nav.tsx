"use client";

import { MenuIcon, StoreIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

import { LogoMark } from "./logo";
import { MAIN_NAV } from "./nav-links";

export function MobileNav() {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon-lg" className="md:hidden" aria-label="باز کردن منو">
          <MenuIcon className="size-5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-[85%] max-w-xs gap-0 p-0">
        <SheetHeader className="border-b border-border p-4">
          <SheetTitle className="flex items-center gap-2">
            <LogoMark className="size-7" /> منو
          </SheetTitle>
        </SheetHeader>
        <nav aria-label="ناوبری موبایل" className="flex flex-col gap-1 p-3">
          {MAIN_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              className="rounded-lg px-3 py-3 font-medium hover:bg-muted"
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto border-t border-border p-4">
          <Button asChild size="lg" className="h-11 w-full">
            <Link href="/register?type=business" onClick={() => setOpen(false)}>
              <StoreIcon data-icon="inline-start" />
              ثبت کسب‌وکار من
            </Link>
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
