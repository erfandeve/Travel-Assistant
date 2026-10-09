"use client";

import { useQuery } from "@tanstack/react-query";
import {
  InboxIcon,
  StoreIcon,
  TriangleAlertIcon,
  UsersIcon,
  WalletIcon,
  MessagesSquareIcon,
  SparklesIcon,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { adminApi, adminKeys } from "@/lib/api/admin";
import { errorMessage } from "@/lib/api/errors";
import { toFaDigits } from "@/lib/format";
import { cn } from "@/lib/utils";

import { BarChart, faInt } from "./bar-chart";
import { PageHeader } from "./ui";

const dayLabel = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const dayFull = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

/** Persian digits with the Persian decimal separator (٫). */
const faDecimal = (s: string) => toFaDigits(s).replace(".", "٫");

function compactTokens(v: number) {
  if (v >= 1_000_000) return `${faDecimal((v / 1_000_000).toFixed(1))} میلیون`;
  if (v >= 1_000) return `${faDecimal((v / 1_000).toFixed(1))} هزار`;
  return faInt(v);
}

const usd = (v: number) => `$${faDecimal(v.toFixed(v < 1 ? 3 : 2))}`;

function StatTile({
  icon: Icon,
  label,
  value,
  sub,
  href,
  tone,
}: {
  icon: typeof UsersIcon;
  label: string;
  value: string;
  sub?: string;
  href?: string;
  tone?: "warning";
}) {
  const body = (
    <div
      className={cn(
        "h-full rounded-2xl border bg-card p-4 shadow-soft transition-colors",
        tone === "warning" ? "border-warning/50" : "border-border",
        href && "hover:border-primary/40",
      )}
    >
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="size-3.5" aria-hidden /> {label}
      </p>
      <p className="mt-2 text-2xl font-extrabold tabular-nums">{value}</p>
      {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

export function AdminDashboard() {
  const [days, setDays] = useState(14);
  const { data, isPending, isError, error } = useQuery({
    queryKey: adminKeys.stats(days),
    queryFn: () => adminApi.stats(days),
  });

  return (
    <div>
      <PageHeader
        title="داشبورد"
        description="نمای کلی کاربران، مکان‌ها و مصرف هوش مصنوعی"
        actions={
          <div
            role="radiogroup"
            aria-label="بازه‌ی زمانی"
            className="flex rounded-lg border border-border p-0.5"
          >
            {[7, 14, 30].map((d) => (
              <button
                key={d}
                role="radio"
                aria-checked={days === d}
                onClick={() => setDays(d)}
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm",
                  days === d
                    ? "bg-secondary font-semibold text-secondary-foreground"
                    : "text-muted-foreground",
                )}
              >
                {toFaDigits(d)} روز
              </button>
            ))}
          </div>
        }
      />

      {isPending ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
      ) : isError ? (
        <EmptyState
          icon={TriangleAlertIcon}
          title="آمار بارگذاری نشد"
          description={errorMessage(error)}
        />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatTile
              icon={InboxIcon}
              label="در انتظار تأیید"
              value={faInt(data.places.pending)}
              sub="برای بررسی کلیک کنید"
              href="/admin/queue"
              tone={data.places.pending ? "warning" : undefined}
            />
            <StatTile
              icon={StoreIcon}
              label="مکان‌های فعال"
              value={faInt(data.places.approved)}
              sub={`از ${faInt(data.places.total)} مکان ثبت‌شده`}
              href="/admin/places"
            />
            <StatTile
              icon={UsersIcon}
              label="کاربران"
              value={faInt(data.users.total)}
              sub={`${faInt(data.users.new_last_7_days)} نفر در ۷ روز اخیر · ${faInt(data.users.business_owners)} صاحب کسب‌وکار`}
              href="/admin/users"
            />
            <StatTile
              icon={MessagesSquareIcon}
              label={`پیام‌ها (${toFaDigits(days)} روز)`}
              value={faInt(data.chat.messages_period)}
              sub={`${faInt(data.chat.conversations_total)} گفتگو در کل`}
              href="/admin/conversations"
            />
            <StatTile
              icon={SparklesIcon}
              label={`توکن مصرفی (${toFaDigits(days)} روز)`}
              value={compactTokens(data.chat.tokens_period)}
            />
            <StatTile
              icon={WalletIcon}
              label={`هزینه‌ی تخمینی (${toFaDigits(days)} روز)`}
              value={usd(data.chat.cost_usd_period)}
              sub="بر اساس قیمت‌های تنظیم‌شده در OPENAI_PRICING"
            />
            <StatTile
              icon={TriangleAlertIcon}
              label="پاسخ‌های ناموفق"
              value={faInt(data.chat.errors_period)}
              tone={data.chat.errors_period ? "warning" : undefined}
              href="/admin/conversations?errors=1"
            />
            <StatTile
              icon={StoreIcon}
              label="ردشده / تعلیق"
              value={`${faInt(data.places.rejected)} / ${faInt(data.places.suspended)}`}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <BarChart
              title="پیام‌های کاربران در روز"
              format={(v) => `${faInt(v)} پیام`}
              data={data.series.map((d) => ({
                key: d.date,
                label: dayLabel.format(new Date(d.date)),
                tooltip: dayFull.format(new Date(d.date)),
                value: d.user_messages,
              }))}
            />
            <BarChart
              title="توکن مصرفی در روز"
              format={(v) => `${compactTokens(v)} توکن`}
              data={data.series.map((d) => ({
                key: d.date,
                label: dayLabel.format(new Date(d.date)),
                tooltip: dayFull.format(new Date(d.date)),
                value: d.input_tokens + d.output_tokens,
              }))}
            />
            <BarChart
              title="هزینه‌ی تخمینی در روز"
              format={usd}
              data={data.series.map((d) => ({
                key: d.date,
                label: dayLabel.format(new Date(d.date)),
                tooltip: dayFull.format(new Date(d.date)),
                value: d.cost_usd,
              }))}
            />
            <section className="rounded-2xl border border-border bg-card p-5 shadow-soft">
              <h2 className="mb-3 font-semibold">بیشترین پیشنهاد توسط دستیار</h2>
              {data.top_recommended.length ? (
                <ol className="space-y-2">
                  {data.top_recommended.map((p, i) => (
                    <li key={p.id} className="flex items-center gap-3 text-sm">
                      <span className="flex size-6 items-center justify-center rounded-full bg-secondary text-xs font-bold text-primary">
                        {toFaDigits(i + 1)}
                      </span>
                      <Link
                        href={`/admin/places/${p.id}`}
                        className="flex-1 truncate hover:text-primary"
                      >
                        {p.name}
                      </Link>
                      <span className="text-muted-foreground">{faInt(p.count)} بار</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-muted-foreground">
                  هنوز دستیار مکانی پیشنهاد نداده است.
                </p>
              )}
              <Button asChild variant="link" className="mt-3 px-0">
                <Link href="/admin/places">مدیریت مکان‌ها</Link>
              </Button>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
