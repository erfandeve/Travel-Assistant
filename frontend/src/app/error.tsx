"use client";

import { TriangleAlertIcon } from "lucide-react";

import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main id="main" className="mx-auto flex min-h-dvh w-full max-w-xl items-center px-4">
      <EmptyState
        className="w-full"
        icon={TriangleAlertIcon}
        title="مشکلی پیش آمد"
        description="خطای غیرمنتظره‌ای رخ داد. لطفاً دوباره تلاش کنید."
        action={
          <Button size="lg" onClick={reset}>
            تلاش دوباره
          </Button>
        }
      />
    </main>
  );
}
