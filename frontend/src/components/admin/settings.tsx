"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2Icon,
  HistoryIcon,
  Loader2Icon,
  RotateCcwIcon,
  SaveIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { adminApi, adminKeys, type SiteSettings, type SystemPrompt } from "@/lib/api/admin";
import { errorMessage } from "@/lib/api/errors";
import { formatJalaliDateTime, toEnDigits, toFaDigits } from "@/lib/format";

import { PageHeader } from "./ui";

export function SettingsAdmin() {
  const settings = useQuery({ queryKey: adminKeys.settings, queryFn: adminApi.settings });
  return (
    <div>
      <PageHeader title="تنظیمات" description="رتبه‌بندی، مدل هوش مصنوعی و پرامپت سیستمی" />
      {settings.isPending ? (
        <Skeleton className="h-96 rounded-2xl" />
      ) : settings.isError ? (
        <EmptyState
          icon={TriangleAlertIcon}
          title="تنظیمات بارگذاری نشد"
          description={errorMessage(settings.error)}
        />
      ) : (
        <div className="space-y-6">
          <RankingSection key={`r-${settings.data.updated_at}`} settings={settings.data} />
          <AISection key={`a-${settings.data.updated_at}`} settings={settings.data} />
          <PromptSection />
        </div>
      )}
    </div>
  );
}

function useSaveSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: adminApi.updateSettings,
    onSuccess: (data) => {
      qc.setQueryData(adminKeys.settings, data);
      toast.success("تنظیمات ذخیره شد.");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
}

function Card({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-7">
      <h2 className="text-lg font-bold">{title}</h2>
      {description && (
        <p className="mt-1 mb-5 text-sm leading-7 text-muted-foreground">{description}</p>
      )}
      {children}
    </section>
  );
}

const WEIGHTS = [
  { key: "ranking_weight_admin", label: "امتیاز ادمین" },
  { key: "ranking_weight_user", label: "امتیاز کاربران" },
  { key: "ranking_weight_featured", label: "ویژه بودن" },
] as const;

function RankingSection({ settings }: { settings: SiteSettings }) {
  const save = useSaveSettings();
  const [w, setW] = useState({
    ranking_weight_admin: settings.ranking_weight_admin,
    ranking_weight_user: settings.ranking_weight_user,
    ranking_weight_featured: settings.ranking_weight_featured,
  });
  const [prior, setPrior] = useState({
    mean: String(settings.rating_prior_mean),
    weight: String(settings.rating_prior_weight),
  });
  const total = w.ranking_weight_admin + w.ranking_weight_user + w.ranking_weight_featured;

  return (
    <Card
      title="ضرایب رتبه‌بندی"
      description="امتیاز هر مکان = جمع وزن‌دار امتیاز ادمین، امتیاز کاربران و ویژه بودن (تقسیم بر جمع ضرایب). با ذخیره، رتبه‌ی همه‌ی مکان‌ها دوباره محاسبه می‌شود."
    >
      <div className="space-y-5">
        {WEIGHTS.map(({ key, label }) => (
          <div key={key} className="grid items-center gap-3 sm:grid-cols-[140px_1fr_110px]">
            <Label>{label}</Label>
            <Slider
              value={[w[key]]}
              min={0}
              max={1}
              step={0.05}
              onValueChange={([v]) => setW({ ...w, [key]: v })}
              aria-label={`ضریب ${label}`}
            />
            <span className="text-sm tabular-nums">
              {toFaDigits(w[key].toFixed(2)).replace(".", "٫")}
              <span className="ms-1 text-xs text-muted-foreground">
                ({toFaDigits(total ? Math.round((w[key] / total) * 100) : 0)}٪)
              </span>
            </span>
          </div>
        ))}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="prior-mean">میانگین پیش‌فرض امتیاز کاربران (۱ تا ۵)</Label>
            <Input
              id="prior-mean"
              dir="ltr"
              className="text-start"
              value={prior.mean}
              onChange={(e) => setPrior({ ...prior, mean: toEnDigits(e.target.value) })}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="prior-weight">وزن میانگین پیش‌فرض (تعداد نظر فرضی)</Label>
            <Input
              id="prior-weight"
              dir="ltr"
              className="text-start"
              value={prior.weight}
              onChange={(e) => setPrior({ ...prior, weight: toEnDigits(e.target.value) })}
            />
          </div>
        </div>
        <p className="text-xs leading-6 text-muted-foreground">
          میانگین پیش‌فرض جلوی این را می‌گیرد که مکانی با یک نظر ۵ ستاره از مکانی با ۵۰ نظر ۴٫۶ جلو
          بزند.
        </p>
        <div className="flex justify-end">
          <Button
            disabled={save.isPending || total <= 0}
            onClick={() =>
              save.mutate({
                ...w,
                rating_prior_mean: Number(prior.mean),
                rating_prior_weight: Number(prior.weight),
              })
            }
          >
            {save.isPending ? <Loader2Icon className="animate-spin" /> : <SaveIcon />} ذخیره و
            محاسبه‌ی دوباره‌ی رتبه‌ها
          </Button>
        </div>
      </div>
    </Card>
  );
}

const EFFORTS: [string, string][] = [
  ["", "پیش‌فرض محیط"],
  ["none", "none"],
  ["low", "low (سریع)"],
  ["medium", "medium"],
  ["high", "high"],
];

function AISection({ settings }: { settings: SiteSettings }) {
  const save = useSaveSettings();
  const eff = settings.effective_ai;
  const [v, setV] = useState({
    ai_model: settings.ai_model,
    ai_summary_model: settings.ai_summary_model,
    ai_reasoning_effort: settings.ai_reasoning_effort,
    ai_temperature: settings.ai_temperature?.toString() ?? "",
    ai_max_output_tokens: settings.ai_max_output_tokens?.toString() ?? "",
    ai_max_tool_rounds: settings.ai_max_tool_rounds?.toString() ?? "",
    ai_daily_message_limit: settings.ai_daily_message_limit?.toString() ?? "",
  });
  const num = (s: string) => (s.trim() === "" ? null : Number(toEnDigits(s)));
  const field = (key: keyof typeof v, label: string, placeholder: string) => (
    <div className="grid gap-1.5">
      <Label htmlFor={key}>{label}</Label>
      <Input
        id={key}
        dir="ltr"
        className="text-start"
        value={v[key]}
        placeholder={placeholder}
        onChange={(e) => setV({ ...v, [key]: e.target.value })}
      />
    </div>
  );

  return (
    <Card
      title="هوش مصنوعی"
      description="هر فیلد خالی یعنی استفاده از مقدار متغیر محیطی سرور (مقدار فعلی در placeholder دیده می‌شود). کلید API فقط در سرور نگه‌داری می‌شود و اینجا قابل مشاهده یا ویرایش نیست."
    >
      <p
        className={`mb-5 flex items-center gap-2 rounded-xl p-3 text-sm ${eff.api_key_configured ? "bg-success/10" : "bg-destructive/10 text-destructive"}`}
      >
        {eff.api_key_configured ? (
          <CheckCircle2Icon className="size-4 text-success" />
        ) : (
          <TriangleAlertIcon className="size-4" />
        )}
        {eff.api_key_configured
          ? "کلید OpenAI روی سرور تنظیم شده است."
          : "کلید OpenAI روی سرور تنظیم نشده؛ گفتگو کار نمی‌کند."}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        {field("ai_model", "مدل پاسخ‌گویی", eff.model)}
        {field("ai_summary_model", "مدل خلاصه‌سازی گفتگو", eff.summary_model)}
        <div className="grid gap-1.5">
          <Label htmlFor="ai_reasoning_effort">سطح استدلال</Label>
          <Select
            value={v.ai_reasoning_effort || "__env"}
            onValueChange={(x) => setV({ ...v, ai_reasoning_effort: x === "__env" ? "" : x })}
          >
            <SelectTrigger id="ai_reasoning_effort" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {EFFORTS.map(([val, label]) => (
                <SelectItem key={val || "__env"} value={val || "__env"}>
                  {val ? label : `${label} (${eff.reasoning_effort ?? "—"})`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {field(
          "ai_temperature",
          "temperature (۰ تا ۲)",
          eff.temperature?.toString() ?? "ارسال نمی‌شود",
        )}
        {field("ai_max_output_tokens", "سقف توکن خروجی هر فراخوانی", String(eff.max_output_tokens))}
        {field("ai_max_tool_rounds", "سقف دور فراخوانی ابزارها", String(eff.max_tool_rounds))}
        {field(
          "ai_daily_message_limit",
          "سقف پیام روزانه‌ی هر کاربر",
          String(eff.daily_message_limit),
        )}
      </div>
      <div className="mt-5 flex justify-end">
        <Button
          disabled={save.isPending}
          onClick={() =>
            save.mutate({
              ai_model: v.ai_model.trim(),
              ai_summary_model: v.ai_summary_model.trim(),
              ai_reasoning_effort: v.ai_reasoning_effort,
              ai_temperature: num(v.ai_temperature),
              ai_max_output_tokens: num(v.ai_max_output_tokens),
              ai_max_tool_rounds: num(v.ai_max_tool_rounds),
              ai_daily_message_limit: num(v.ai_daily_message_limit),
            })
          }
        >
          {save.isPending ? <Loader2Icon className="animate-spin" /> : <SaveIcon />} ذخیره
        </Button>
      </div>
    </Card>
  );
}

function PromptSection() {
  const qc = useQueryClient();
  const prompts = useQuery({ queryKey: adminKeys.prompts, queryFn: adminApi.prompts });
  const def = useQuery({
    queryKey: ["admin", "default-prompt"],
    queryFn: adminApi.defaultPrompt,
    staleTime: Infinity,
  });
  const active = prompts.data?.find((p) => p.is_active) ?? null;
  const [draft, setDraft] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const base = active?.content ?? def.data?.content ?? "";
  const text = draft ?? base;

  const refresh = () => qc.invalidateQueries({ queryKey: adminKeys.prompts });
  const create = useMutation({
    mutationFn: () => adminApi.createPrompt(text, note),
    onSuccess: (p) => {
      toast.success(`نسخه‌ی ${toFaDigits(p.version)} ذخیره و فعال شد.`);
      setDraft(null);
      setNote("");
      refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const activate = useMutation({
    mutationFn: (p: SystemPrompt) => adminApi.activatePrompt(p.id),
    onSuccess: (p) => {
      toast.success(`نسخه‌ی ${toFaDigits(p.version)} فعال شد.`);
      setDraft(null);
      refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const useDefault = useMutation({
    mutationFn: adminApi.useDefaultPrompt,
    onSuccess: () => {
      toast.success("پرامپت پیش‌فرض فعال شد.");
      setDraft(null);
      refresh();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <Card
      title="پرامپت سیستمی"
      description="هر ذخیره یک نسخه‌ی جدید می‌سازد؛ نسخه‌های قبلی همیشه قابل بازگشت‌اند. اطلاعات زنده (تاریخ، دسته‌ها، تگ‌ها و شهرها) را سرور خودکار به انتهای پرامپت اضافه می‌کند."
    >
      <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
        <div className="space-y-3">
          <p className="text-sm">
            نسخه‌ی فعال:{" "}
            <strong>{active ? `نسخه‌ی ${toFaDigits(active.version)}` : "پیش‌فرض داخلی"}</strong>
            {draft !== null && draft !== base && (
              <span className="ms-2 text-warning">· تغییرات ذخیره‌نشده</span>
            )}
          </p>
          {prompts.isPending || def.isPending ? (
            <Skeleton className="h-96" />
          ) : (
            <Textarea
              value={text}
              onChange={(e) => setDraft(e.target.value)}
              rows={20}
              className="font-mono text-sm leading-7"
              aria-label="متن پرامپت سیستمی"
            />
          )}
          <p className="text-xs text-muted-foreground">{toFaDigits(text.length)} کاراکتر</p>
          <div className="flex flex-wrap items-end gap-3">
            <div className="grid min-w-64 flex-1 gap-1.5">
              <Label htmlFor="prompt-note">توضیح این تغییر</Label>
              <Input
                id="prompt-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="مثلاً: تأکید بیشتر بر رعایت بودجه"
              />
            </div>
            <Button
              disabled={create.isPending || draft === null || draft === base}
              onClick={() => create.mutate()}
            >
              {create.isPending ? <Loader2Icon className="animate-spin" /> : <SaveIcon />} ذخیره
              به‌عنوان نسخه‌ی جدید و فعال‌سازی
            </Button>
          </div>
        </div>

        <aside className="space-y-3">
          <h3 className="flex items-center gap-1.5 font-semibold">
            <HistoryIcon className="size-4" /> تاریخچه
          </h3>
          <ol className="max-h-[32rem] space-y-2 overflow-y-auto">
            {prompts.data?.map((p) => (
              <li
                key={p.id}
                className={`rounded-xl border p-3 text-sm ${p.is_active ? "border-primary bg-secondary/50" : "border-border"}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">نسخه‌ی {toFaDigits(p.version)}</span>
                  {p.is_active ? (
                    <span className="text-xs font-semibold text-primary">فعال</span>
                  ) : (
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={activate.isPending}
                      onClick={() => activate.mutate(p)}
                    >
                      فعال‌سازی
                    </Button>
                  )}
                </div>
                {p.note && <p className="mt-1 text-xs">{p.note}</p>}
                <p className="mt-1 text-xs text-muted-foreground">
                  {p.created_by_display ?? "—"} · {formatJalaliDateTime(p.created_at)}
                </p>
                <button
                  type="button"
                  className="mt-1 text-xs text-primary hover:underline"
                  onClick={() => setDraft(p.content)}
                >
                  بارگذاری در ویرایشگر
                </button>
              </li>
            ))}
            {prompts.data?.length === 0 && (
              <li className="text-sm text-muted-foreground">
                هنوز نسخه‌ای ذخیره نشده؛ پرامپت پیش‌فرض داخلی فعال است.
              </li>
            )}
          </ol>
          {active && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => useDefault.mutate()}
              disabled={useDefault.isPending}
            >
              <RotateCcwIcon /> بازگشت به پیش‌فرض داخلی
            </Button>
          )}
        </aside>
      </div>
    </Card>
  );
}
