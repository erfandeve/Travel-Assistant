"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookmarkIcon, ChevronDownIcon, MapIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { ItineraryBlock } from "@/components/blocks/itinerary-block";
import { PlaceCard } from "@/components/blocks/place-card";
import { EmptyState } from "@/components/common/empty-state";
import { PlaceSheetProvider } from "@/components/places/place-sheet";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SAVED_PLACES_KEY } from "@/hooks/use-saved";
import { errorMessage } from "@/lib/api/errors";
import { savedApi } from "@/lib/api/places";
import type { SavedItem } from "@/lib/api/types";
import type { ItineraryBlock as ItineraryData } from "@/lib/chat/types";
import { formatJalaliDate, toFaDigits } from "@/lib/format";

export function SavedItems() {
  const qc = useQueryClient();
  const places = useQuery({ queryKey: SAVED_PLACES_KEY, queryFn: () => savedApi.list("place") });
  const trips = useQuery({
    queryKey: ["saved", "itinerary"],
    queryFn: () => savedApi.list("itinerary"),
  });
  const remove = useMutation({
    mutationFn: (item: SavedItem) => savedApi.remove(item.id),
    onSuccess: (_, item) => {
      qc.invalidateQueries({ queryKey: ["saved", item.kind] });
      toast.success("از ذخیره‌شده‌ها حذف شد.");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <PlaceSheetProvider>
      <h1 className="mb-6 text-2xl font-bold">ذخیره‌شده‌ها</h1>
      <Tabs defaultValue="places">
        <TabsList>
          <TabsTrigger value="places" className="px-4">
            مکان‌ها {places.data ? `(${toFaDigits(places.data.count)})` : ""}
          </TabsTrigger>
          <TabsTrigger value="trips" className="px-4">
            برنامه‌های سفر {trips.data ? `(${toFaDigits(trips.data.count)})` : ""}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="places" className="mt-6">
          {places.isPending ? (
            <Grid />
          ) : places.isError ? (
            <EmptyState
              icon={BookmarkIcon}
              title="بارگذاری انجام نشد"
              description={errorMessage(places.error)}
            />
          ) : places.data.results.length === 0 ? (
            <EmptyState
              icon={BookmarkIcon}
              title="هنوز مکانی ذخیره نکرده‌اید"
              description="روی دکمه‌ی «ذخیره» در کارت هر مکان بزنید تا اینجا جمع شوند."
              action={
                <Button asChild>
                  <Link href="/chat">پیدا کردن مکان با دستیار</Link>
                </Button>
              }
            />
          ) : (
            <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {places.data.results.map((item) =>
                item.place ? (
                  <li key={item.id} className="flex">
                    <PlaceCard place={item.place} className="w-full" />
                  </li>
                ) : null,
              )}
            </ul>
          )}
        </TabsContent>

        <TabsContent value="trips" className="mt-6">
          {trips.isPending ? (
            <Skeleton className="h-40 rounded-2xl" />
          ) : trips.isError ? (
            <EmptyState
              icon={MapIcon}
              title="بارگذاری انجام نشد"
              description={errorMessage(trips.error)}
            />
          ) : trips.data.results.length === 0 ? (
            <EmptyState
              icon={MapIcon}
              title="هنوز برنامه‌ی سفری ذخیره نکرده‌اید"
              description="از دستیار بخواهید برایتان برنامه بچیند و آن را با دکمه‌ی «ذخیره» نگه دارید."
              action={
                <Button asChild>
                  <Link href="/chat">ساخت برنامه‌ی سفر</Link>
                </Button>
              }
            />
          ) : (
            <ul className="space-y-4">
              {trips.data.results.map((item) => (
                <SavedTrip key={item.id} item={item} onRemove={() => remove.mutate(item)} />
              ))}
            </ul>
          )}
        </TabsContent>
      </Tabs>
    </PlaceSheetProvider>
  );
}

function SavedTrip({ item, onRemove }: { item: SavedItem; onRemove: () => void }) {
  const [open, setOpen] = useState(false);
  const block = item.itinerary as unknown as ItineraryData | null;
  return (
    <li className="rounded-2xl border border-border bg-card shadow-soft">
      <div className="flex items-center gap-3 p-4">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-3 text-start"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
            <MapIcon className="size-5" aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block truncate font-semibold">{item.title}</span>
            <span className="text-xs text-muted-foreground">
              {block ? `${toFaDigits(block.days_count)} روز در ${block.city?.name} · ` : ""}
              ذخیره‌شده در {formatJalaliDate(item.created_at)}
            </span>
          </span>
          <ChevronDownIcon
            className={`ms-auto size-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
            aria-hidden
          />
        </button>
        <Button size="icon-sm" variant="ghost" aria-label={`حذف ${item.title}`} onClick={onRemove}>
          <Trash2Icon />
        </Button>
      </div>
      {open && block && (
        <div className="border-t border-border p-3 sm:p-4">
          <ItineraryBlock block={block} />
        </div>
      )}
    </li>
  );
}

function Grid() {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-80 rounded-2xl" />
      ))}
    </div>
  );
}
