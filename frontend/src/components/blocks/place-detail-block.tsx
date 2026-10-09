"use client";

import { PlaceDetailView } from "@/components/places/place-detail-view";
import type { PlaceDetailBlock as PlaceDetailBlockData } from "@/lib/chat/types";

export function PlaceDetailBlock({ block }: { block: PlaceDetailBlockData }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-soft">
      <PlaceDetailView place={block.place} />
    </div>
  );
}
