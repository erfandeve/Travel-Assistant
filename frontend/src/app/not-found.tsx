import { CompassIcon } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main id="main" className="mx-auto flex min-h-dvh w-full max-w-xl items-center px-4">
      <EmptyState
        className="w-full"
        icon={CompassIcon}
        title="این صفحه پیدا نشد"
        description="شاید آدرس اشتباه وارد شده یا این صفحه جابه‌جا شده باشد."
        action={
          <Button asChild size="lg">
            <Link href="/">بازگشت به صفحه‌ی اصلی</Link>
          </Button>
        }
      />
    </main>
  );
}
