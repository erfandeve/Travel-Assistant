import Link from "next/link";
import { useId } from "react";

import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

/** Jaajoo mark: map pin with the sunrise→violet→blue brand gradient (matches the logo artwork). */
export function LogoMark({ className }: { className?: string }) {
  const id = `jaajoo-${useId().replace(/:/g, "")}`;
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-8", className)}>
      <defs>
        <linearGradient id={id} x1="6" y1="3" x2="26" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#ffb020" />
          <stop offset=".3" stopColor="#ff5a3c" />
          <stop offset=".55" stopColor="#e0338f" />
          <stop offset=".78" stopColor="#8b3dff" />
          <stop offset="1" stopColor="#2f7bff" />
        </linearGradient>
      </defs>
      <path
        fill={`url(#${id})`}
        fillRule="evenodd"
        d="M16 1.8C9.2 1.8 4.2 6.8 4.2 13.3c0 7.7 9.6 15.6 10.9 16.6a1.5 1.5 0 0 0 1.8 0c1.3-1 10.9-8.9 10.9-16.6C27.8 6.8 22.8 1.8 16 1.8Zm0 6.2a5.3 5.3 0 1 0 0 10.6 5.3 5.3 0 0 0 0-10.6Z"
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
