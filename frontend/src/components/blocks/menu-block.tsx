"use client";

import { ChevronLeftIcon } from "lucide-react";

import { MenuSections } from "@/components/places/place-detail-view";
import { usePlaceSheet } from "@/components/places/place-sheet";
import { Button } from "@/components/ui/button";
import type { MenuBlock as MenuBlockData } from "@/lib/chat/types";

export function MenuBlock({ block }: { block: MenuBlockData }) {
  const { openPlace } = usePlaceSheet();
  return (
    <section
      className="rounded-2xl border border-border bg-card p-4 shadow-soft"
      aria-label={`منوی ${block.place.name}`}
    >
      <div className="mb-4 flex items-center justify-between gap-2">
        <h3 className="font-bold">منوی {block.place.name}</h3>
        <Button variant="ghost" size="sm" onClick={() => openPlace(block.place.slug)}>
          جزئیات مکان <ChevronLeftIcon data-icon="inline-end" />
        </Button>
      </div>
      {block.sections.length ? (
        <MenuSections sections={block.sections} />
      ) : (
        <p className="text-sm text-muted-foreground">آیتمی در این بخش ثبت نشده است.</p>
      )}
    </section>
  );
}
