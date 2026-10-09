"use client";

import { useQuery } from "@tanstack/react-query";
import { createContext, use, useCallback, useMemo, useState, type ReactNode } from "react";

import { EmptyState } from "@/components/common/empty-state";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { errorMessage } from "@/lib/api/errors";
import { placesApi } from "@/lib/api/places";
import { TriangleAlertIcon } from "lucide-react";

import { PlaceDetailView, type PlaceTab } from "./place-detail-view";

interface PlaceSheetContext {
  openPlace: (slug: string, tab?: PlaceTab) => void;
}

const Ctx = createContext<PlaceSheetContext | null>(null);

/** null outside a provider — callers then fall back to normal links (SEO pages). */
export function useOptionalPlaceSheet() {
  return use(Ctx);
}

export function usePlaceSheet() {
  const value = use(Ctx);
  if (!value) throw new Error("usePlaceSheet must be used inside <PlaceSheetProvider>");
  return value;
}

/** Opens place details in a side panel so the user never leaves the chat. */
export function PlaceSheetProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<{ slug: string; tab: PlaceTab } | null>(null);
  const [open, setOpen] = useState(false);

  const openPlace = useCallback((slug: string, tab: PlaceTab = "about") => {
    setTarget({ slug, tab });
    setOpen(true);
  }, []);

  const value = useMemo(() => ({ openPlace }), [openPlace]);

  return (
    <Ctx value={value}>
      {children}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="left"
          className="w-full gap-0 overflow-y-auto p-0 sm:max-w-xl data-[side=left]:sm:max-w-xl"
        >
          <SheetTitle className="sr-only">جزئیات مکان</SheetTitle>
          <SheetDescription className="sr-only">اطلاعات کامل، منو و ساعت کاری</SheetDescription>
          {target && <PlaceSheetBody key={`${target.slug}-${target.tab}`} {...target} />}
        </SheetContent>
      </Sheet>
    </Ctx>
  );
}

function PlaceSheetBody({ slug, tab }: { slug: string; tab: PlaceTab }) {
  const query = useQuery({
    queryKey: ["place", slug],
    queryFn: () => placesApi.detail(slug),
    staleTime: 5 * 60_000,
  });
  if (query.isPending) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="در حال بارگذاری">
        <Skeleton className="aspect-[16/9] w-full rounded-none" />
        <div className="space-y-3 px-5">
          <Skeleton className="h-7 w-1/2" />
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    );
  }
  if (query.isError) {
    return (
      <EmptyState
        className="m-5"
        icon={TriangleAlertIcon}
        title="اطلاعات این مکان بارگذاری نشد"
        description={errorMessage(query.error)}
      />
    );
  }
  return <PlaceDetailView place={query.data} initialTab={tab} />;
}
