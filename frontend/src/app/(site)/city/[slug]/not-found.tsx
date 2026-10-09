import { MapPinOffIcon } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";

export default function CityNotFound() {
  return (
    <div className="mx-auto w-full max-w-xl px-4 py-16">
      <EmptyState
        icon={MapPinOffIcon}
        title="این شهر پیدا نشد"
        description="آدرس را بررسی کنید یا از صفحه‌ی اصلی یکی از شهرهای موجود را انتخاب کنید."
        action={
          <Button asChild>
            <Link href="/">بازگشت به صفحه‌ی اصلی</Link>
          </Button>
        }
      />
    </div>
  );
}
