import { MessageCircleIcon } from "lucide-react";
import type { Metadata } from "next";

import { EmptyState } from "@/components/common/empty-state";

export const metadata: Metadata = { title: "گفتگو با دستیار" };

export default function Page() {
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-12 sm:px-6">
      <EmptyState
        icon={MessageCircleIcon}
        title="گفتگو با دستیار"
        description="صفحه‌ی گفتگو در مرحله‌ی بعدی ساخت آماده می‌شود."
      />
    </div>
  );
}
