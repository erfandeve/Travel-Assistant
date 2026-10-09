"use client";

import { PlaceEditor } from "@/components/business/place-editor";

import { ModerationPanel } from "./moderation-panel";

export function AdminPlaceEditor({ id }: { id: string }) {
  return (
    <PlaceEditor
      id={id}
      backHref="/admin/places"
      backLabel="همه‌ی مکان‌ها"
      renderExtra={(place) => <ModerationPanel key={place.updated_at} place={place} />}
    />
  );
}
