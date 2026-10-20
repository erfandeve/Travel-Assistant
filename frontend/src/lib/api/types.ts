import type { Role } from "@/config/site";

export interface User {
  id: string;
  email: string | null;
  phone: string | null;
  username: string | null;
  name: string;
  avatar: string | null;
  role: Role;
  date_joined: string;
}

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

// --- Places (mirrors backend apps/places/serializers.py) ---------------------------

export type CategoryKind = "food" | "entertainment" | "nature" | "culture" | "shopping" | "lodging";

export type PlaceStatus = "pending" | "approved" | "rejected" | "suspended";

export type DayKey = "sat" | "sun" | "mon" | "tue" | "wed" | "thu" | "fri";

/** [open, close] in "HH:MM"; close < open means past midnight. */
export type OpeningHours = Partial<Record<DayKey, [string, string][]>>;

export interface Province {
  id: string;
  name: string;
  slug: string;
  order: number;
}

export interface City {
  id: string;
  name: string;
  slug: string;
  province: string;
  province_name: string;
  is_capital: boolean;
  latitude: number | null;
  longitude: number | null;
  place_count?: number;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  parent: string | null;
  kind: CategoryKind;
  icon: string;
  description: string;
  order: number;
  is_active: boolean;
}

export interface Tag {
  id: string;
  name: string;
  slug: string;
  kind: "cuisine" | "feature" | "vibe" | "product";
}

export interface CategoryRef {
  id: string;
  name: string;
  slug: string;
  kind: CategoryKind;
  icon: string;
}

export interface CityRef {
  id: string;
  name: string;
  slug: string;
}

export interface SignatureItem {
  id: string;
  name: string;
  price: number;
  image: string | null;
}

export interface PlaceCard {
  id: string;
  slug: string;
  name: string;
  short_description: string;
  category: CategoryRef;
  city: CityRef;
  province: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  tags: string[];
  logo_thumb: string | null;
  cover: string | null;
  cover_thumb: string | null;
  price_level: 1 | 2 | 3 | 4;
  avg_cost_per_person: number;
  admin_score: number;
  user_rating_avg: number;
  user_rating_count: number;
  rank_score: number;
  is_featured: boolean;
  is_sample: boolean;
  /** null = hours unknown */
  is_open_now: boolean | null;
  signature_item: SignatureItem | null;
}

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  image: string | null;
  image_thumb: string | null;
  section: string;
  section_label: string;
  is_signature: boolean;
  is_available: boolean;
  order: number;
}

export interface MenuSection {
  section: string;
  label: string;
  items: MenuItem[];
}

export interface Activity {
  id: string;
  name: string;
  description: string;
  price: number;
  price_unit: string;
  duration_minutes: number | null;
  min_age: number | null;
  max_age: number | null;
  image: string | null;
  image_thumb: string | null;
  is_available: boolean;
  order: number;
}

export interface PlaceImage {
  id: string;
  image: string;
  thumb: string | null;
  caption: string;
  order: number;
}

export interface PlaceDetail extends PlaceCard {
  description: string;
  phone: string;
  website: string;
  instagram: string;
  telegram: string;
  logo: string | null;
  opening_hours: OpeningHours;
  opening_hours_display: { day: DayKey; label: string; intervals: [string, string][] | null }[];
  hours_note: string;
  menu_url: string;
  menu_qr: string | null;
  gallery: PlaceImage[];
  menu: MenuSection[];
  activities: Activity[];
  updated_at: string;
}

export interface PlaceFilters {
  city?: string;
  province?: string;
  category?: string;
  tags?: string;
  max_cost?: number;
  min_cost?: number;
  price_level?: string;
  open_now?: boolean;
  featured?: boolean;
  q?: string;
  ordering?: "rank" | "rating" | "cost" | "-cost" | "newest";
  page?: number;
}

export interface SavedItem {
  id: string;
  kind: "place" | "itinerary";
  place: PlaceCard | null;
  title: string;
  itinerary: Record<string, unknown> | null;
  source_message_id: string;
  created_at: string;
}
