"use client";

import { useQuery } from "@tanstack/react-query";
import {
  BookmarkIcon,
  MessageSquareTextIcon,
  PencilIcon,
  PlusIcon,
  SparklesIcon,
  StarIcon,
  StoreIcon,
  TriangleAlertIcon,
} from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/common/empty-state";
import { ImageFallback, MediaImage } from "@/components/places/media-image";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useSession } from "@/hooks/use-session";
import { businessApi, businessKeys, type ManagedPlace } from "@/lib/api/business";
import { errorMessage } from "@/lib/api/errors";
import { formatDecimal, formatJalaliDate, toFaDigits } from "@/lib/format";

import { StatusBadge, StatusMessage } from "./status-badge";

export function BusinessDashboard() {
  const { user } = useSession();
  const query = useQuery({ queryKey: businessKeys.places, queryFn: businessApi.list });
  const places = query.data?.results ?? [];

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold">داشبورد کسب‌وکار</h1>
          <p className="text-muted-foreground">
            {user?.role === "admin"
              ? "شما مدیر سایت هستید؛ همه‌ی مکان‌ها در پنل مدیریت هم در دسترس‌اند."
              : "وضعیت و آمار کسب‌وکارهای شما"}
          </p>
        </div>
        <Button asChild size="lg">
          <Link href="/business/register">
            <PlusIcon data-icon="inline-start" /> ثبت کسب‌وکار جدید
          </Link>
        </Button>
      </header>

      {query.isPending ? (
        <div className="grid gap-5 md:grid-cols-2">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-80 rounded-2xl" />
          ))}
        </div>
      ) : query.isError ? (
        <EmptyState
          icon={TriangleAlertIcon}
          title="بارگذاری انجام نشد"
          description={errorMessage(query.error)}
        />
      ) : places.length === 0 ? (
        <EmptyState
          icon={StoreIcon}
          title="هنوز کسب‌وکاری ثبت نکرده‌اید"
          description="کسب‌وکارتان را در چند مرحله‌ی کوتاه ثبت کنید تا دستیار هوشمند آن را به مسافران و مشتریان پیشنهاد دهد."
          action={
            <Button asChild size="lg">
              <Link href="/business/register">شروع ثبت کسب‌وکار</Link>
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-5 md:grid-cols-2">
          {places.map((place) => (
            <li key={place.id}>
              <PlaceSummaryCard place={place} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PlaceSummaryCard({ place }: { place: ManagedPlace }) {
  const stats = [
    {
      icon: SparklesIcon,
      label: "پیشنهاد توسط دستیار",
      value: toFaDigits(place.ai_recommendation_count),
    },
    {
      icon: StarIcon,
      label: "امتیاز کاربران",
      value: place.user_rating_count
        ? `${formatDecimal(place.user_rating_avg)} (${toFaDigits(place.user_rating_count)})`
        : "—",
    },
    { icon: BookmarkIcon, label: "ذخیره توسط کاربران", value: toFaDigits(place.saved_count) },
    { icon: MessageSquareTextIcon, label: "نظرها", value: toFaDigits(place.review_count) },
  ];
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-soft">
      <div className="relative aspect-[16/7]">
        {place.cover_thumb ? (
          <MediaImage src={place.cover_thumb} alt="" fill sizes="(max-width: 768px) 100vw, 50vw" />
        ) : (
          <ImageFallback className="absolute inset-0" label={place.name} />
        )}
        <StatusBadge
          status={place.status}
          className="absolute start-3 top-3 bg-background/90 backdrop-blur"
        />
      </div>
      <div className="flex flex-1 flex-col gap-4 p-5">
        <div>
          <h2 className="text-lg font-bold">{place.name}</h2>
          <p className="text-sm text-muted-foreground">
            {place.category_detail?.name} · {place.city_detail?.name} · ثبت{" "}
            {formatJalaliDate(place.created_at)}
          </p>
        </div>
        <StatusMessage
          status={place.status}
          reason={place.status_reason}
          adminNote={place.admin_note}
        />
        <dl className="grid grid-cols-2 gap-3">
          {stats.map((s) => (
            <div key={s.label} className="rounded-xl bg-muted/50 p-3">
              <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <s.icon className="size-3.5" aria-hidden /> {s.label}
              </dt>
              <dd className="mt-1 text-lg font-bold">{s.value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-auto flex flex-wrap gap-2">
          <Button asChild>
            <Link href={`/business/places/${place.id}`}>
              <PencilIcon data-icon="inline-start" /> ویرایش اطلاعات، منو و عکس‌ها
            </Link>
          </Button>
          {place.status === "approved" && (
            <Button asChild variant="outline">
              <Link href={`/places/${place.slug}`}>مشاهده‌ی صفحه</Link>
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}
