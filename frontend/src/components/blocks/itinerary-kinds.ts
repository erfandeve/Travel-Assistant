import {
  BedDoubleIcon,
  CarIcon,
  CoffeeIcon,
  EggFriedIcon,
  Gamepad2Icon,
  LandmarkIcon,
  MapPinIcon,
  ShoppingBagIcon,
  UtensilsCrossedIcon,
  WavesIcon,
  type LucideIcon,
} from "lucide-react";

import type { ItineraryKind } from "@/lib/chat/types";

export const KIND_LABELS: Record<ItineraryKind, string> = {
  breakfast: "صبحانه",
  lunch: "ناهار",
  dinner: "شام",
  cafe: "کافه",
  activity: "تفریح",
  pool: "استخر",
  sightseeing: "گردش",
  shopping: "خرید",
  rest: "استراحت",
  travel: "جابه‌جایی",
  other: "برنامه",
};

export const KIND_ICONS: Record<ItineraryKind, LucideIcon> = {
  breakfast: EggFriedIcon,
  lunch: UtensilsCrossedIcon,
  dinner: UtensilsCrossedIcon,
  cafe: CoffeeIcon,
  activity: Gamepad2Icon,
  pool: WavesIcon,
  sightseeing: LandmarkIcon,
  shopping: ShoppingBagIcon,
  rest: BedDoubleIcon,
  travel: CarIcon,
  other: MapPinIcon,
};

/** Dot/icon colours by budget bucket (shared tokens). */
export const BUCKET_STYLES = {
  food: "bg-saffron text-saffron-foreground",
  fun: "bg-primary text-primary-foreground",
  other: "bg-muted text-muted-foreground",
} as const;
