import { CircleCheckIcon, CircleDashedIcon, CircleSlashIcon, CircleXIcon } from "lucide-react";

import type { PlaceStatus } from "@/lib/api/types";
import { cn } from "@/lib/utils";

const STYLES: Record<
  PlaceStatus,
  { label: string; className: string; icon: typeof CircleCheckIcon }
> = {
  pending: {
    label: "در انتظار تأیید",
    className: "bg-warning/15 text-foreground border-warning/40",
    icon: CircleDashedIcon,
  },
  approved: {
    label: "تأییدشده و فعال",
    className: "bg-success/12 text-success border-success/30",
    icon: CircleCheckIcon,
  },
  rejected: {
    label: "ردشده",
    className: "bg-destructive/10 text-destructive border-destructive/30",
    icon: CircleXIcon,
  },
  suspended: {
    label: "تعلیق‌شده",
    className: "bg-muted text-muted-foreground border-border",
    icon: CircleSlashIcon,
  },
};

export function StatusBadge({ status, className }: { status: PlaceStatus; className?: string }) {
  const s = STYLES[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        s.className,
        className,
      )}
    >
      <s.icon className="size-3.5" aria-hidden /> {s.label}
    </span>
  );
}

export function StatusMessage({
  status,
  reason,
  adminNote,
}: {
  status: PlaceStatus;
  reason: string;
  adminNote: string;
}) {
  const text =
    status === "pending"
      ? "اطلاعات شما در صف بررسی است. پس از تأیید، کسب‌وکارتان به کاربران و دستیار هوشمند نمایش داده می‌شود."
      : status === "rejected"
        ? `ثبت شما تأیید نشد${reason ? `: ${reason}` : "."} پس از اصلاح، با ذخیره‌ی تغییرات دوباره برای بررسی ارسال می‌شود.`
        : status === "suspended"
          ? `نمایش این کسب‌وکار موقتاً متوقف شده است${reason ? `: ${reason}` : "."}`
          : null;
  if (!text && !adminNote) return null;
  return (
    <div className="space-y-2 rounded-2xl border border-border bg-muted/50 p-4 text-sm leading-7">
      {text && <p>{text}</p>}
      {adminNote && (
        <p className="rounded-xl bg-card p-3">
          <span className="font-semibold">یادداشت تیم بررسی: </span>
          {adminNote}
        </p>
      )}
    </div>
  );
}
