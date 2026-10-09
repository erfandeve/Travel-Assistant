import Link from "next/link";

import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-8", className)}>
      <rect width="32" height="32" rx="10" className="fill-primary" />
      <path
        d="M16 7.5c-3.6 0-6.5 2.8-6.5 6.4 0 4.6 5.3 9.6 6 10.2a.8.8 0 0 0 1 0c.7-.6 6-5.6 6-10.2 0-3.6-2.9-6.4-6.5-6.4Z"
        className="fill-primary-foreground"
      />
      <circle cx="16" cy="13.9" r="2.6" className="fill-saffron" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      className={cn("flex items-center gap-2 rounded-lg font-bold tracking-tight", className)}
      aria-label={`${siteConfig.name} — صفحه‌ی اصلی`}
    >
      <LogoMark />
      <span className="text-lg">{siteConfig.name}</span>
    </Link>
  );
}
