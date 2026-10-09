import { StarIcon } from "lucide-react";

import { formatTomanCompact, toFaDigits } from "@/lib/format";
import { cn } from "@/lib/utils";

export function RatingBadge({
  avg,
  count,
  className,
}: {
  avg: number;
  count: number;
  className?: string;
}) {
  if (!count) {
    return <span className={cn("text-xs text-muted-foreground", className)}>بدون امتیاز</span>;
  }
  return (
    <span
      className={cn("inline-flex items-center gap-1 text-sm font-semibold", className)}
      aria-label={`امتیاز ${toFaDigits(avg.toFixed(1))} از ۵ بر اساس ${toFaDigits(count)} نظر`}
    >
      <StarIcon className="size-4 fill-saffron text-saffron" aria-hidden />
      {toFaDigits(avg.toFixed(1))}
      <span className="text-xs font-normal text-muted-foreground">({toFaDigits(count)})</span>
    </span>
  );
}

export function OpenStatus({ open, className }: { open: boolean | null; className?: string }) {
  if (open === null) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-xs font-medium",
        open ? "text-success" : "text-destructive",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn("size-1.5 rounded-full", open ? "bg-success" : "bg-destructive")}
      />
      {open ? "الان باز است" : "الان بسته است"}
    </span>
  );
}

export function CostPerPerson({ value, className }: { value: number; className?: string }) {
  if (!value) return <span className={cn("text-sm text-muted-foreground", className)}>رایگان</span>;
  return (
    <span className={cn("text-sm", className)}>
      <span className="font-semibold">{formatTomanCompact(value)}</span>
      <span className="text-xs text-muted-foreground"> / نفر</span>
    </span>
  );
}

export function SampleBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "rounded-full bg-background/85 px-2 py-0.5 text-[11px] font-medium text-muted-foreground backdrop-blur",
        className,
      )}
      title="این مکان داده‌ی نمونه است"
    >
      نمونه
    </span>
  );
}

export function mapUrl(place: {
  latitude: number | null;
  longitude: number | null;
  name: string;
  address: string;
}) {
  const query =
    place.latitude !== null && place.longitude !== null
      ? `${place.latitude},${place.longitude}`
      : `${place.name} ${place.address}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
