import { StoreIcon } from "lucide-react";
import type { Metadata } from "next";

import { EmptyState } from "@/components/common/empty-state";

export const metadata: Metadata = { title: "داشبورد کسب‌وکار" };

export default function Page() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-12 sm:px-6">
      <EmptyState
        icon={StoreIcon}
        title="داشبورد کسب‌وکار"
        description="ثبت و مدیریت کسب‌وکار در مرحله‌ی بعدی ساخت فعال می‌شود."
      />
    </div>
  );
}
