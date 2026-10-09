import { MapPinOffIcon } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";

export default function PlaceNotFound() {
  return (
    <div className="mx-auto w-full max-w-xl px-4 py-16">
      <EmptyState
        icon={MapPinOffIcon}
        title="این مکان پیدا نشد"
        description="ممکن است حذف شده یا هنوز تأیید نشده باشد."
        action={
          <Button asChild>
            <Link href="/">بازگشت به صفحه‌ی اصلی</Link>
          </Button>
        }
      />
    </div>
  );
}
