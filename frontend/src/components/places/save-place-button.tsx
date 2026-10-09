"use client";

import { BookmarkCheckIcon, BookmarkIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useSavedPlaces, useToggleSavedPlace } from "@/hooks/use-saved";
import { cn } from "@/lib/utils";

export function SavePlaceButton({
  placeId,
  className,
  size = "sm",
  showLabel = true,
}: {
  placeId: string;
  className?: string;
  size?: "sm" | "icon-sm" | "lg";
  showLabel?: boolean;
}) {
  const saved = useSavedPlaces();
  const toggle = useToggleSavedPlace();
  const savedId = saved.get(placeId);
  const Icon = savedId ? BookmarkCheckIcon : BookmarkIcon;
  return (
    <Button
      type="button"
      variant="ghost"
      size={size}
      className={cn(savedId && "text-primary", className)}
      disabled={toggle.isPending}
      aria-pressed={Boolean(savedId)}
      aria-label={savedId ? "حذف از ذخیره‌شده‌ها" : "ذخیره"}
      onClick={(e) => {
        e.stopPropagation();
        toggle.mutate({ placeId, savedId });
      }}
    >
      <Icon className={cn(savedId && "fill-current")} />
      {showLabel && (savedId ? "ذخیره شد" : "ذخیره")}
    </Button>
  );
}
