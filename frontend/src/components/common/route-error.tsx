"use client";

import { RotateCcwIcon, TriangleAlertIcon } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";

/** Segment error boundary body: keeps the surrounding layout (header/sidebar) usable. */
export function RouteError({
  error,
  reset,
  homeHref = "/",
}: {
  error: Error & { digest?: string };
  reset: () => void;
  homeHref?: string;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="mx-auto w-full max-w-xl px-4 py-16">
      <EmptyState
        icon={TriangleAlertIcon}
        title="مشکلی پیش آمد"
        description="این بخش بارگذاری نشد. دوباره تلاش کنید؛ اگر مشکل ادامه داشت کمی بعد سر بزنید."
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={reset}>
              <RotateCcwIcon /> تلاش دوباره
            </Button>
            <Button asChild variant="outline">
              <Link href={homeHref}>بازگشت</Link>
            </Button>
          </div>
        }
      />
      {error.digest && (
        <p className="ltr mt-3 text-center text-xs text-muted-foreground">ref: {error.digest}</p>
      )}
    </div>
  );
}
