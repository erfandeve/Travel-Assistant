"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CheckIcon, Loader2Icon, PauseIcon, SparklesIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { adminApi, adminKeys } from "@/lib/api/admin";
import { businessKeys, type ManagedPlace } from "@/lib/api/business";
import { errorMessage } from "@/lib/api/errors";
import { toFaDigits } from "@/lib/format";

import { ReasonDialog } from "./ui";

export function ModerationPanel({ place }: { place: ManagedPlace }) {
  const qc = useQueryClient();
  const [score, setScore] = useState(place.admin_score);
  const [note, setNote] = useState(place.admin_note);
  const [dialog, setDialog] = useState<"reject" | "suspend" | null>(null);

  const apply = (updated: ManagedPlace, message: string) => {
    qc.setQueryData(businessKeys.place(place.id), updated);
    qc.invalidateQueries({ queryKey: adminKeys.allPlaces });
    qc.invalidateQueries({ queryKey: ["admin", "stats"] });
    toast.success(message);
  };
  const run = useMutation({
    mutationFn: async (fn: () => Promise<[ManagedPlace, string]>) => fn(),
    onSuccess: ([updated, message]) => apply(updated, message),
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <section
      className="grid gap-5 rounded-2xl border border-primary/30 bg-secondary/30 p-5 lg:grid-cols-[1fr_1fr]"
      aria-label="ابزارهای مدیریت"
    >
      <div className="space-y-4">
        <h2 className="font-semibold">بررسی و وضعیت</h2>
        <div className="flex flex-wrap gap-2">
          {place.status !== "approved" && (
            <Button
              disabled={run.isPending}
              onClick={() =>
                run.mutate(async () => [await adminApi.approve(place.id), "مکان تأیید شد."])
              }
            >
              <CheckIcon /> تأیید
            </Button>
          )}
          {place.status !== "rejected" && (
            <Button variant="outline" onClick={() => setDialog("reject")}>
              <XIcon /> رد
            </Button>
          )}
          {place.status !== "suspended" && (
            <Button variant="outline" onClick={() => setDialog("suspend")}>
              <PauseIcon /> تعلیق
            </Button>
          )}
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Switch
            checked={place.is_featured}
            onCheckedChange={(v) =>
              run.mutate(async () => [
                await adminApi.feature(place.id, v),
                v ? "ویژه شد." : "از حالت ویژه خارج شد.",
              ])
            }
          />
          <SparklesIcon className="size-4 text-saffron" aria-hidden /> مکان ویژه (اثر در رتبه‌بندی و
          صفحه‌ی اصلی)
        </label>
        <div className="space-y-2">
          <label htmlFor="admin-note" className="text-sm font-medium">
            یادداشت برای صاحب کسب‌وکار
          </label>
          <Textarea
            id="admin-note"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="مثلاً: لطفاً عکس کاور باکیفیت‌تری بارگذاری کنید."
          />
          <Button
            size="sm"
            variant="outline"
            disabled={note === place.admin_note || run.isPending}
            onClick={() =>
              run.mutate(async () => [await adminApi.note(place.id, note), "یادداشت ذخیره شد."])
            }
          >
            ذخیره‌ی یادداشت
          </Button>
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="font-semibold">امتیاز ادمین</h2>
        <p className="text-sm text-muted-foreground">
          ۶۰٪ وزن رتبه‌بندی پیش‌فرض. فقط مدیران می‌توانند تعیینش کنند.
        </p>
        <div className="flex items-center gap-4">
          <Slider
            value={[score]}
            min={0}
            max={10}
            step={0.1}
            onValueChange={([v]) => setScore(v)}
            aria-label="امتیاز ادمین"
            className="flex-1"
          />
          <output className="w-12 text-center text-2xl font-extrabold tabular-nums">
            {toFaDigits(score.toFixed(1)).replace(".", "٫")}
          </output>
        </div>
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            امتیاز ترکیبی فعلی: {toFaDigits((place.rank_score * 100).toFixed(1)).replace(".", "٫")}{" "}
            از ۱۰۰
          </span>
          <Button
            size="sm"
            disabled={score === place.admin_score || run.isPending}
            onClick={() =>
              run.mutate(async () => [
                await adminApi.score(place.id, Math.round(score * 10) / 10),
                "امتیاز ثبت شد.",
              ])
            }
          >
            {run.isPending && <Loader2Icon className="animate-spin" />} ثبت امتیاز
          </Button>
        </div>
      </div>

      <ReasonDialog
        open={dialog !== null}
        onOpenChange={(o) => !o && setDialog(null)}
        title={dialog === "reject" ? "رد کردن مکان" : "تعلیق مکان"}
        description={
          dialog === "reject"
            ? "صاحب کسب‌وکار دلیل را می‌بیند و پس از اصلاح می‌تواند دوباره ارسال کند."
            : "مکان از نتایج و دستیار حذف می‌شود تا وقتی دوباره تأیید شود."
        }
        confirmLabel={dialog === "reject" ? "رد کن" : "تعلیق کن"}
        onConfirm={async (reason) => {
          try {
            const updated =
              dialog === "reject"
                ? await adminApi.reject(place.id, reason)
                : await adminApi.suspend(place.id, reason);
            apply(updated, dialog === "reject" ? "مکان رد شد." : "مکان تعلیق شد.");
          } catch (e) {
            toast.error(errorMessage(e));
            throw e;
          }
        }}
      />
    </section>
  );
}
