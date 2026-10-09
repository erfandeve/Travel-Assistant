import { BookmarkIcon } from "lucide-react";
import type { Metadata } from "next";

import { EmptyState } from "@/components/common/empty-state";

export const metadata: Metadata = { title: "ذخیره‌شده‌ها" };

export default function Page() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-12 sm:px-6">
      <EmptyState
        icon={BookmarkIcon}
        title="ذخیره‌شده‌ها"
        description="مکان‌ها و برنامه‌های سفری که ذخیره می‌کنی اینجا نمایش داده می‌شوند."
      />
    </div>
  );
}
