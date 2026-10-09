import { InfoIcon, TriangleAlertIcon } from "lucide-react";

import type { NoticeBlock as NoticeBlockData } from "@/lib/chat/types";
import { cn } from "@/lib/utils";

export function NoticeBlock({ block }: { block: NoticeBlockData }) {
  const warning = block.level === "warning";
  const Icon = warning ? TriangleAlertIcon : InfoIcon;
  return (
    <div
      role={warning ? "alert" : "note"}
      className={cn(
        "flex gap-3 rounded-xl border p-3.5 text-sm leading-7",
        warning
          ? "border-warning/50 bg-warning/10 text-foreground"
          : "border-primary/25 bg-secondary/60 text-secondary-foreground",
      )}
    >
      <Icon
        className={cn("mt-1 size-4 shrink-0", warning ? "text-warning" : "text-primary")}
        aria-hidden
      />
      <p>{block.message}</p>
    </div>
  );
}
