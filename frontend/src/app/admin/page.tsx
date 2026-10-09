import { ShieldIcon } from "lucide-react";
import type { Metadata } from "next";

import { EmptyState } from "@/components/common/empty-state";

export const metadata: Metadata = { title: "پنل مدیریت" };

export default function Page() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-12 sm:px-6">
      <EmptyState
        icon={ShieldIcon}
        title="پنل مدیریت"
        description="پنل مدیریت در مرحله‌ی بعدی ساخت آماده می‌شود."
      />
    </div>
  );
}
