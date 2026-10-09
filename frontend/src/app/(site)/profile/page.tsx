import { UserIcon } from "lucide-react";
import type { Metadata } from "next";

import { EmptyState } from "@/components/common/empty-state";

export const metadata: Metadata = { title: "تنظیمات پروفایل" };

export default function Page() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-12 sm:px-6">
      <EmptyState
        icon={UserIcon}
        title="تنظیمات پروفایل"
        description="به‌زودی می‌توانی اطلاعات حسابت را از اینجا ویرایش کنی."
      />
    </div>
  );
}
