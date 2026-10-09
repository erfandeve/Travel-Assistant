"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { InfoIcon, MapPinIcon, SparklesIcon, UtensilsIcon } from "lucide-react";

import { ImageFallback, MediaImage } from "@/components/places/media-image";
import {
  CostPerPerson,
  OpenStatus,
  RatingBadge,
  SampleBadge,
  mapUrl,
} from "@/components/places/place-meta";
import { useOptionalPlaceSheet } from "@/components/places/place-sheet";
import { SavePlaceButton } from "@/components/places/save-place-button";
import { Button } from "@/components/ui/button";
import type { MenuItem, PlaceCard as PlaceCardData } from "@/lib/api/types";
import { formatToman, toFaDigits } from "@/lib/format";
import { cn } from "@/lib/utils";

interface PlaceCardProps {
  place: PlaceCardData;
  rank?: number;
  reason?: string;
  highlight?: MenuItem | null;
  className?: string;
}

export function PlaceCard({ place, rank, reason, highlight, className }: PlaceCardProps) {
  // Inside the chat details open in a side sheet; elsewhere (city/home pages) they are links.
  const sheet = useOptionalPlaceSheet();
  const href = `/places/${encodeURIComponent(place.slug)}`;
  const signature = highlight
    ? {
        name: highlight.name,
        price: highlight.price,
        image: highlight.image_thumb || highlight.image,
      }
    : place.signature_item;
  const isFood = place.category.kind === "food";

  return (
    <article
      className={cn(
        "group/card flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-soft transition-all duration-200 focus-within:ring-2 focus-within:ring-ring/40 hover:-translate-y-0.5 hover:shadow-lift",
        className,
      )}
    >
      <Trigger
        sheet={sheet}
        slug={place.slug}
        href={href}
        className="relative block aspect-[16/10] w-full overflow-hidden text-start outline-none"
        label={`جزئیات ${place.name}`}
      >
        {place.cover_thumb || place.cover ? (
          <MediaImage
            src={(place.cover_thumb || place.cover)!}
            alt=""
            fill
            sizes="(max-width: 640px) 90vw, 320px"
            className="transition-transform duration-500 group-hover/card:scale-[1.03]"
          />
        ) : (
          <ImageFallback className="absolute inset-0" label={place.name} />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />
        <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          {rank ? (
            <span className="flex size-8 items-center justify-center rounded-full bg-background/90 text-sm font-bold shadow-soft backdrop-blur">
              {toFaDigits(rank)}
            </span>
          ) : (
            <span />
          )}
          <div className="flex gap-1.5">
            {place.is_featured && (
              <span className="inline-flex items-center gap-1 rounded-full bg-saffron px-2 py-0.5 text-[11px] font-semibold text-saffron-foreground">
                <SparklesIcon className="size-3" /> ویژه
              </span>
            )}
            {place.is_sample && <SampleBadge />}
          </div>
        </div>
        {place.logo_thumb && (
          <MediaImage
            src={place.logo_thumb}
            alt=""
            width={44}
            height={44}
            className="absolute start-3 bottom-3 size-11 rounded-xl border-2 border-background shadow-lift"
          />
        )}
      </Trigger>

      <div className="flex flex-1 flex-col gap-2.5 p-4">
        <div>
          <h3 className="line-clamp-1 font-bold">
            <Trigger
              sheet={sheet}
              slug={place.slug}
              href={href}
              className="text-start hover:text-primary"
            >
              {place.name}
            </Trigger>
          </h3>
          <p className="text-xs text-muted-foreground">
            {place.category.name} · {place.city.name}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <RatingBadge avg={place.user_rating_avg} count={place.user_rating_count} />
          <CostPerPerson value={place.avg_cost_per_person} />
          <OpenStatus open={place.is_open_now} />
        </div>

        {reason && <p className="text-sm leading-6 text-foreground/80">{reason}</p>}

        {signature && (
          <div className="flex items-center gap-2.5 rounded-xl bg-accent/50 p-2">
            {signature.image ? (
              <MediaImage
                src={signature.image}
                alt=""
                width={40}
                height={40}
                className="size-10 shrink-0 rounded-lg"
              />
            ) : (
              <UtensilsIcon className="mx-2 size-4 text-accent-foreground" aria-hidden />
            )}
            <div className="min-w-0 text-xs">
              <p className="text-accent-foreground">غذای شاخص</p>
              <p className="truncate font-semibold">
                {signature.name}
                <span className="ms-1 font-normal text-muted-foreground">
                  · {formatToman(signature.price)}
                </span>
              </p>
            </div>
          </div>
        )}

        <p className="line-clamp-1 flex items-center gap-1 text-xs text-muted-foreground">
          <MapPinIcon className="size-3 shrink-0" aria-hidden /> {place.address}
        </p>

        <div className="-mx-1.5 mt-auto flex flex-wrap items-center gap-0.5 border-t border-border pt-2">
          {isFood && (
            <Button
              asChild={!sheet}
              variant="ghost"
              size="sm"
              onClick={sheet ? () => sheet.openPlace(place.slug, "menu") : undefined}
            >
              {sheet ? (
                <>
                  <UtensilsIcon /> منو
                </>
              ) : (
                <Link href={`${href}?tab=menu`}>
                  <UtensilsIcon /> منو
                </Link>
              )}
            </Button>
          )}
          <Button
            asChild={!sheet}
            variant="ghost"
            size="sm"
            onClick={sheet ? () => sheet.openPlace(place.slug) : undefined}
          >
            {sheet ? (
              <>
                <InfoIcon /> جزئیات
              </>
            ) : (
              <Link href={href}>
                <InfoIcon /> جزئیات
              </Link>
            )}
          </Button>
          <Button asChild variant="ghost" size="sm">
            <a href={mapUrl(place)} target="_blank" rel="noopener noreferrer">
              <MapPinIcon /> نقشه
            </a>
          </Button>
          <SavePlaceButton placeId={place.id} className="ms-auto" />
        </div>
      </div>
    </article>
  );
}

function Trigger({
  sheet,
  slug,
  href,
  className,
  label,
  children,
}: {
  sheet: ReturnType<typeof useOptionalPlaceSheet>;
  slug: string;
  href: string;
  className?: string;
  label?: string;
  children: ReactNode;
}) {
  if (sheet) {
    return (
      <button
        type="button"
        onClick={() => sheet.openPlace(slug)}
        className={className}
        aria-label={label}
      >
        {children}
      </button>
    );
  }
  return (
    <Link href={href} className={className} aria-label={label}>
      {children}
    </Link>
  );
}
