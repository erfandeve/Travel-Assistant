"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckIcon, InboxIcon, PencilIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/common/empty-state";
import { ImageFallback, MediaImage } from "@/components/places/media-image";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { adminApi, adminKeys } from "@/lib/api/admin";
import type { ManagedPlace } from "@/lib/api/business";
import { errorMessage } from "@/lib/api/errors";
import { formatJalaliDate, formatTomanCompact, toFaDigits } from "@/lib/format";

import { PageHeader, ReasonDialog } from "./ui";

export function ApprovalQueue() {
  const qc = useQueryClient();
  const params = { status: "pending", ordering: "newest", page_size: 50 };
  const query = useQuery({
    queryKey: adminKeys.places(params),
    queryFn: () => adminApi.places(params),
  });
  const [rejecting, setRejecting] = useState<ManagedPlace | null>(null);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: adminKeys.allPlaces });
    qc.invalidateQueries({ queryKey: ["admin", "stats"] });
  };
  const approve = useMutation({
    mutationFn: (id: string) => adminApi.approve(id),
    onSuccess: (p) => {
      toast.success(`«${p.name}» تأیید شد.`);
      refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <div>
      <PageHeader
        title="صف تأیید"
        description="کسب‌وکارهایی که منتظر بررسی هستند (قدیمی‌ترین‌ها پایین‌تر)"
      />
      {query.isPending ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : query.isError ? (
        <EmptyState
          icon={InboxIcon}
          title="بارگذاری انجام نشد"
          description={errorMessage(query.error)}
        />
      ) : query.data.results.length === 0 ? (
        <EmptyState
          icon={InboxIcon}
          title="صف خالی است 🎉"
          description="فعلاً کسب‌وکاری منتظر بررسی نیست."
        />
      ) : (
        <ul className="space-y-4">
          {query.data.results.map((p) => (
            <li
              key={p.id}
              className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-4 shadow-soft sm:flex-row"
            >
              <div className="relative aspect-[16/10] w-full shrink-0 overflow-hidden rounded-xl sm:w-48">
                {p.cover_thumb ? (
                  <MediaImage src={p.cover_thumb} alt="" fill sizes="200px" />
                ) : (
                  <ImageFallback className="absolute inset-0" label={p.name} />
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <h2 className="text-lg font-bold">{p.name}</h2>
                <p className="text-sm text-muted-foreground">
                  {p.category_detail?.name} · {p.city_detail?.name} ·{" "}
                  {p.owner_display ?? "بدون مالک"} · ثبت {formatJalaliDate(p.created_at)}
                </p>
                {p.short_description && <p className="text-sm">{p.short_description}</p>}
                <p className="text-xs text-muted-foreground">
                  {p.address} · هزینه/نفر{" "}
                  {p.avg_cost_per_person ? formatTomanCompact(p.avg_cost_per_person) : "—"} ·{" "}
                  {toFaDigits(p.gallery_count)} عکس ·{" "}
                  {p.tags.length ? `${toFaDigits(p.tags.length)} تگ` : "بدون تگ"}
                  {!p.cover && " · ⚠ بدون کاور"}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-start gap-2 sm:flex-col">
                <Button onClick={() => approve.mutate(p.id)} disabled={approve.isPending}>
                  <CheckIcon /> تأیید
                </Button>
                <Button variant="outline" onClick={() => setRejecting(p)}>
                  <XIcon /> رد
                </Button>
                <Button asChild variant="ghost">
                  <Link href={`/admin/places/${p.id}`}>
                    <PencilIcon /> بررسی کامل
                  </Link>
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <ReasonDialog
        open={rejecting !== null}
        onOpenChange={(o) => !o && setRejecting(null)}
        title={`رد کردن «${rejecting?.name ?? ""}»`}
        description="صاحب کسب‌وکار دلیل را در داشبوردش می‌بیند."
        confirmLabel="رد کن"
        onConfirm={async (reason) => {
          if (!rejecting) return;
          try {
            await adminApi.reject(rejecting.id, reason);
            toast.success("رد شد.");
            refresh();
          } catch (e) {
            toast.error(errorMessage(e));
            throw e;
          }
        }}
      />
    </div>
  );
}
