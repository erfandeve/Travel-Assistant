"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { PlusIcon, SparklesIcon, StoreIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { useTaxonomy } from "@/components/business/fields/basics-fields";
import { StatusBadge } from "@/components/business/status-badge";
import { EmptyState } from "@/components/common/empty-state";
import { ImageFallback, MediaImage } from "@/components/places/media-image";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { adminApi, adminKeys } from "@/lib/api/admin";
import { errorMessage } from "@/lib/api/errors";
import { placesApi } from "@/lib/api/places";
import { formatJalaliDate, formatTomanCompact, toFaDigits } from "@/lib/format";

import { PageHeader, Pager, SearchBox, TableShell, td, th } from "./ui";

const ALL = "__all";

export function PlacesTable() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState(ALL);
  const [city, setCity] = useState(ALL);
  const [category, setCategory] = useState(ALL);
  const [page, setPage] = useState(1);
  const { categories } = useTaxonomy();
  const cities = useQuery({
    queryKey: ["cities", "with-places"],
    queryFn: () => placesApi.cities({}),
    staleTime: 3_600_000,
  });

  const params = {
    q,
    page,
    status: status === ALL ? undefined : status,
    city: city === ALL ? undefined : city,
    category: category === ALL ? undefined : category,
  };
  const query = useQuery({
    queryKey: adminKeys.places(params),
    queryFn: () => adminApi.places(params),
    placeholderData: keepPreviousData,
  });
  const reset =
    <T,>(fn: (v: T) => void) =>
    (v: T) => {
      fn(v);
      setPage(1);
    };

  return (
    <div>
      <PageHeader
        title="مکان‌ها"
        description="همه‌ی مکان‌ها با هر وضعیتی؛ ایجاد، ویرایش، امتیازدهی و بررسی"
        actions={
          <Button asChild>
            <Link href="/admin/places/new">
              <PlusIcon data-icon="inline-start" /> مکان جدید
            </Link>
          </Button>
        }
      />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SearchBox value={q} onChange={reset(setQ)} placeholder="جستجوی نام مکان…" />
        <FilterSelect
          label="وضعیت"
          value={status}
          onChange={reset(setStatus)}
          options={[
            ["pending", "در انتظار تأیید"],
            ["approved", "تأییدشده"],
            ["rejected", "ردشده"],
            ["suspended", "تعلیق‌شده"],
          ]}
        />
        <FilterSelect
          label="شهر"
          value={city}
          onChange={reset(setCity)}
          options={(cities.data ?? []).map((c) => [c.slug, c.name])}
        />
        <FilterSelect
          label="دسته‌بندی"
          value={category}
          onChange={reset(setCategory)}
          options={categories.map((c) => [c.slug, c.parent ? `— ${c.name}` : c.name])}
        />
      </div>

      {query.isPending ? (
        <Skeleton className="h-96 w-full rounded-2xl" />
      ) : query.isError ? (
        <EmptyState
          icon={StoreIcon}
          title="بارگذاری انجام نشد"
          description={errorMessage(query.error)}
        />
      ) : query.data.results.length === 0 ? (
        <EmptyState
          icon={StoreIcon}
          title="مکانی با این شرایط پیدا نشد"
          description="فیلترها را تغییر دهید."
        />
      ) : (
        <>
          <TableShell label="فهرست مکان‌ها">
            <thead className="border-b border-border bg-muted/40">
              <tr>
                <th className={th}>مکان</th>
                <th className={th}>شهر</th>
                <th className={th}>وضعیت</th>
                <th className={th}>امتیاز ادمین</th>
                <th className={th}>کاربران</th>
                <th className={th}>هزینه/نفر</th>
                <th className={th}>ثبت</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {query.data.results.map((p) => (
                <tr key={p.id} className="transition-colors hover:bg-muted/40">
                  <td className={td}>
                    <Link
                      href={`/admin/places/${p.id}`}
                      className="flex items-center gap-3 font-medium hover:text-primary"
                    >
                      {p.cover_thumb ? (
                        <MediaImage
                          src={p.cover_thumb}
                          alt=""
                          width={48}
                          height={32}
                          className="h-8 w-12 shrink-0 rounded-md"
                        />
                      ) : (
                        <ImageFallback
                          className="h-8 w-12 shrink-0 rounded-md text-xs"
                          label={p.name}
                        />
                      )}
                      <span className="min-w-0">
                        <span className="flex items-center gap-1">
                          {p.name}
                          {p.is_featured && (
                            <SparklesIcon className="size-3.5 text-saffron" aria-label="ویژه" />
                          )}
                        </span>
                        <span className="block text-xs font-normal text-muted-foreground">
                          {p.category_detail?.name}
                          {p.is_sample ? " · نمونه" : ""}
                        </span>
                      </span>
                    </Link>
                  </td>
                  <td className={td}>{p.city_detail?.name}</td>
                  <td className={td}>
                    <StatusBadge status={p.status} />
                  </td>
                  <td className={`${td} tabular-nums`}>
                    {toFaDigits(p.admin_score.toFixed(1)).replace(".", "٫")}
                  </td>
                  <td className={`${td} tabular-nums`}>
                    {p.user_rating_count
                      ? `${toFaDigits(p.user_rating_avg.toFixed(1)).replace(".", "٫")} (${toFaDigits(p.user_rating_count)})`
                      : "—"}
                  </td>
                  <td className={td}>
                    {p.avg_cost_per_person ? formatTomanCompact(p.avg_cost_per_person) : "—"}
                  </td>
                  <td className={`${td} text-muted-foreground`}>
                    {formatJalaliDate(p.created_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </TableShell>
          <Pager page={page} count={query.data.count} onPage={setPage} />
        </>
      )}
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: string[][];
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="h-10 w-full" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{label}: همه</SelectItem>
        {options.map(([v, l]) => (
          <SelectItem key={v} value={v}>
            {l}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
