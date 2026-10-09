"use client";

import {
  BookmarkIcon,
  CalendarDaysIcon,
  PrinterIcon,
  Share2Icon,
  TriangleAlertIcon,
  UsersIcon,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { MediaImage } from "@/components/places/media-image";
import { usePlaceSheet } from "@/components/places/place-sheet";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { siteConfig } from "@/config/site";
import { errorMessage } from "@/lib/api/errors";
import { savedApi } from "@/lib/api/places";
import type { ItineraryBlock as ItineraryData, ItineraryItem } from "@/lib/chat/types";
import { formatToman, formatTomanCompact, toFaDigits } from "@/lib/format";
import { cn } from "@/lib/utils";

import { BudgetSummary } from "./budget-summary";
import { itineraryToText, printItinerary } from "./itinerary-export";
import { BUCKET_STYLES, KIND_ICONS, KIND_LABELS } from "./itinerary-kinds";

export function ItineraryBlock({ block, messageId }: { block: ItineraryData; messageId?: string }) {
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const share = async () => {
    const text = itineraryToText(block);
    try {
      if (navigator.share) {
        await navigator.share({ title: block.title, text });
        return;
      }
      await navigator.clipboard.writeText(text);
      toast.success("متن برنامه کپی شد.");
    } catch (error) {
      if ((error as Error).name !== "AbortError") toast.error("اشتراک‌گذاری انجام نشد.");
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      await savedApi.saveItinerary(
        block as unknown as Record<string, unknown>,
        messageId && !messageId.includes("-") ? messageId : undefined,
      );
      setSaved(true);
      toast.success("برنامه در ذخیره‌شده‌ها قرار گرفت.");
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      aria-label={block.title}
      className="rounded-2xl border border-border bg-card shadow-soft"
    >
      <header className="space-y-3 p-4 pb-3 sm:p-5 sm:pb-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h3 className="text-lg font-bold">{block.title}</h3>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <CalendarDaysIcon className="size-4" aria-hidden />
                {toFaDigits(block.days_count)} روز در {block.city.name}
              </span>
              <span className="inline-flex items-center gap-1">
                <UsersIcon className="size-4" aria-hidden />
                {toFaDigits(block.party_size)} نفر
              </span>
            </p>
          </div>
          <div className="flex gap-1">
            <Button variant="outline" size="sm" onClick={save} disabled={saving || saved}>
              <BookmarkIcon className={cn(saved && "fill-current")} />
              {saved ? "ذخیره شد" : "ذخیره"}
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              onClick={share}
              aria-label="اشتراک‌گذاری برنامه"
            >
              <Share2Icon />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="چاپ یا خروجی PDF"
              onClick={() => {
                if (!printItinerary(block, siteConfig.name)) {
                  toast.error("پنجره‌ی چاپ باز نشد؛ اجازه‌ی باز شدن پنجره را بدهید.");
                }
              }}
            >
              <PrinterIcon />
            </Button>
          </div>
        </div>
      </header>

      {/* Sticky so the budget stays visible while scrolling through the days. */}
      <div className="sticky top-2 z-10 px-4 sm:px-5">
        <BudgetSummary budget={block.budget} />
      </div>

      <Tabs
        defaultValue={String(block.days[0]?.day_number ?? 1)}
        className="px-4 pt-4 pb-5 sm:px-5"
      >
        <TabsList className="w-full scrollbar-thin justify-start overflow-x-auto">
          {block.days.map((day) => (
            <TabsTrigger
              key={day.day_number}
              value={String(day.day_number)}
              className="flex-none px-4"
            >
              روز {toFaDigits(day.day_number)}
            </TabsTrigger>
          ))}
        </TabsList>
        {block.days.map((day) => (
          <TabsContent key={day.day_number} value={String(day.day_number)} className="pt-4">
            <div className="mb-4 flex items-baseline justify-between gap-2">
              <h4 className="font-semibold">{day.title}</h4>
              <span className="text-sm text-muted-foreground">
                جمع روز:{" "}
                <span className="font-semibold text-foreground">
                  {formatTomanCompact(day.day_total)}
                </span>
              </span>
            </div>
            <ol className="relative space-y-4">
              {day.items.map((item, index) => (
                <TimelineItem
                  key={`${item.time}-${index}`}
                  item={item}
                  last={index === day.items.length - 1}
                />
              ))}
            </ol>
          </TabsContent>
        ))}
      </Tabs>
    </section>
  );
}

function TimelineItem({ item, last }: { item: ItineraryItem; last: boolean }) {
  const { openPlace } = usePlaceSheet();
  const Icon = KIND_ICONS[item.kind];
  const chosen = [...item.menu_items, ...item.activities];

  return (
    <li className="relative flex gap-3">
      {/* Time + rail (start side; mirrors automatically in RTL) */}
      <div className="flex w-12 shrink-0 flex-col items-center">
        <span className="text-xs font-semibold tabular-nums">{toFaDigits(item.time)}</span>
        <span
          className={cn(
            "mt-1 flex size-8 items-center justify-center rounded-full ring-4 shadow-soft ring-card",
            BUCKET_STYLES[item.budget_bucket],
          )}
          aria-hidden
        >
          <Icon className="size-4" />
        </span>
        {!last && <span className="mt-1 w-px flex-1 bg-border" aria-hidden />}
      </div>

      <div className="min-w-0 flex-1 pb-1">
        <div className="rounded-xl border border-border bg-background/60 p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">
                {KIND_LABELS[item.kind]}
                {item.end_time && ` · تا ${toFaDigits(item.end_time)}`}
              </p>
              <p className="font-semibold">{item.title}</p>
            </div>
            {item.estimated_cost > 0 ? (
              <span className="shrink-0 text-sm font-semibold text-primary">
                {formatTomanCompact(item.estimated_cost)}
              </span>
            ) : (
              item.kind !== "rest" && (
                <span className="shrink-0 text-xs text-muted-foreground">بدون هزینه</span>
              )
            )}
          </div>

          {item.place && (
            <button
              type="button"
              onClick={() => openPlace(item.place!.slug)}
              className="mt-2.5 flex w-full items-center gap-2.5 rounded-lg bg-muted/60 p-2 text-start transition-colors hover:bg-muted"
            >
              {item.place.cover_thumb ? (
                <MediaImage
                  src={item.place.cover_thumb}
                  alt=""
                  width={56}
                  height={40}
                  className="h-10 w-14 shrink-0 rounded-md"
                />
              ) : null}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{item.place.name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {item.place.address}
                </span>
              </span>
            </button>
          )}

          {chosen.length > 0 && (
            <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="انتخاب‌های پیشنهادی">
              {chosen.map((c) => (
                <li
                  key={c.id}
                  className="rounded-full border border-border bg-card px-2.5 py-1 text-xs"
                >
                  {c.name}
                  <span className="ms-1 text-muted-foreground">
                    {c.price ? formatToman(c.price) : "رایگان"}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {item.note && <p className="mt-2 text-sm leading-6 text-muted-foreground">{item.note}</p>}

          {item.warnings.map((w) => (
            <p key={w} className="mt-2 flex gap-1.5 text-xs leading-5 text-warning">
              <TriangleAlertIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {w}
            </p>
          ))}
        </div>
      </div>
    </li>
  );
}
