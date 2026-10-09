import { MapPinIcon } from "lucide-react";
import type { Metadata } from "next";

import { EmptyState } from "@/components/common/empty-state";

export const metadata: Metadata = { title: "مرور شهر" };

export default function CityPage() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-12 sm:px-6">
      <EmptyState
        icon={MapPinIcon}
        title="مرور مکان‌های شهر"
        description="فهرست مکان‌های هر شهر به‌زودی اینجا نمایش داده می‌شود."
      />
    </div>
  );
}
