"use client";

import { useSearchParams } from "next/navigation";

/** Returns the `?next=` path only if it's a same-site relative path. */
export function useSafeNext(fallback = "/chat") {
  const next = useSearchParams().get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}
