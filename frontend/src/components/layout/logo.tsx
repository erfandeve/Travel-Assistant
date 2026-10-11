import Link from "next/link";
import { useId } from "react";

import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

/** Fyndo mark: map pin with the brand blue→teal gradient and an AI sparkle. */
export function LogoMark({ className }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-8", className)}>
      <defs>
        <linearGradient
          id={`fyndo-${id}`}
          x1="4"
          y1="2"
          x2="28"
          y2="30"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" style={{ stopColor: "var(--brand-from, #2463d6)" }} />
          <stop offset="1" style={{ stopColor: "var(--brand-to, #1fb5a3)" }} />
        </linearGradient>
      </defs>
      <path
        d="M16 1.8C9.2 1.8 4.2 6.8 4.2 13.3c0 7.7 9.6 15.6 10.9 16.6a1.5 1.5 0 0 0 1.8 0c1.3-1 10.9-8.9 10.9-16.6C27.8 6.8 22.8 1.8 16 1.8Z"
        fill={`url(#fyndo-${id})`}
      />
      <circle cx="16" cy="13.2" r="7.1" fill="#fff" />
      <path
        d="M16 7.9l1.45 3.35 3.35 1.45-3.35 1.45L16 17.5l-1.45-3.35-3.35-1.45 3.35-1.45Z"
        fill="#14305e"
      />
    </svg>
  );
}

export function Logo({
  className,
  showLatin = false,
}: {
  className?: string;
  showLatin?: boolean;
}) {
  return (
    <Link
      href="/"
      className={cn("flex items-center gap-2 rounded-lg font-bold tracking-tight", className)}
      aria-label={`${siteConfig.name} (${siteConfig.nameEn}) — صفحه‌ی اصلی`}
    >
      <LogoMark />
      <span className="text-lg">{siteConfig.name}</span>
      {showLatin && (
        <span className="hidden text-sm font-semibold text-muted-foreground sm:inline" lang="en">
          {siteConfig.nameEn}
        </span>
      )}
    </Link>
  );
}
