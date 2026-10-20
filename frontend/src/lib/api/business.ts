import { api } from "./client";
import type {
  Activity,
  CategoryRef,
  CityRef,
  MenuItem,
  OpeningHours,
  Paginated,
  PlaceImage,
  PlaceStatus,
} from "./types";

/** Mirrors backend PlaceManageSerializer. */
export interface ManagedPlace {
  id: string;
  slug: string;
  name: string;
  owner: string | null;
  owner_display: string | null;
  category: string;
  category_detail: CategoryRef;
  tags: string[];
  short_description: string;
  description: string;
  province: string;
  city: string;
  city_detail: CityRef;
  address: string;
  latitude: number | null;
  longitude: number | null;
  phone: string;
  website: string;
  instagram: string;
  telegram: string;
  logo: string | null;
  logo_thumb: string | null;
  cover: string | null;
  cover_thumb: string | null;
  opening_hours: OpeningHours;
  hours_note: string;
  menu_url: string;
  menu_qr: string | null;
  /** null = unlimited */
  item_limits: { menu?: number | null; activities?: number | null };
  price_level: number;
  avg_cost_per_person: number;
  admin_score: number;
  user_rating_avg: number;
  user_rating_count: number;
  rank_score: number;
  status: PlaceStatus;
  status_label: string;
  status_reason: string;
  admin_note: string;
  is_featured: boolean;
  is_sample: boolean;
  ai_recommendation_count: number;
  saved_count: number;
  review_count: number;
  gallery_count: number;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export type PlaceWrite = Partial<
  Pick<
    ManagedPlace,
    | "name"
    | "category"
    | "tags"
    | "short_description"
    | "description"
    | "city"
    | "address"
    | "latitude"
    | "longitude"
    | "phone"
    | "website"
    | "instagram"
    | "telegram"
    | "opening_hours"
    | "hours_note"
    | "menu_url"
    | "price_level"
    | "avg_cost_per_person"
  >
>;

export interface MenuItemWrite {
  name: string;
  description?: string;
  price: number;
  section: string;
  is_signature?: boolean;
  is_available?: boolean;
  image?: File | null;
}

export interface ActivityWrite {
  name: string;
  description?: string;
  price: number;
  price_unit?: string;
  duration_minutes?: number | null;
  min_age?: number | null;
  image?: File | null;
}

/** JSON unless a File is present, then multipart (nulls are omitted). */
function body(data: object): Record<string, unknown> | FormData {
  const entries = Object.entries(data).filter(([, v]) => v !== undefined);
  if (!entries.some(([, v]) => v instanceof File)) return Object.fromEntries(entries);
  const form = new FormData();
  for (const [key, value] of entries) {
    if (value === null) continue;
    form.append(key, value instanceof File ? value : String(value));
  }
  return form;
}

const base = "/manage/places";

export const businessApi = {
  list: () => api<Paginated<ManagedPlace>>(`${base}/`, { query: { page_size: 100 } }),
  get: (id: string) => api<ManagedPlace>(`${base}/${id}/`),
  create: (data: PlaceWrite) => api<ManagedPlace>(`${base}/`, { method: "POST", body: data }),
  update: (id: string, data: PlaceWrite) =>
    api<ManagedPlace>(`${base}/${id}/`, { method: "PATCH", body: data }),
  uploadMedia: (id: string, files: { logo?: File; cover?: File; menu_qr?: File }) => {
    const form = new FormData();
    if (files.logo) form.append("logo", files.logo);
    if (files.cover) form.append("cover", files.cover);
    if (files.menu_qr) form.append("menu_qr", files.menu_qr);
    return api<ManagedPlace>(`${base}/${id}/`, { method: "PATCH", body: form });
  },
  remove: (id: string) => api<void>(`${base}/${id}/`, { method: "DELETE" }),

  images: (id: string) => api<PlaceImage[]>(`${base}/${id}/images/`),
  addImage: (id: string, file: File, caption = "") => {
    const form = new FormData();
    form.append("image", file);
    if (caption) form.append("caption", caption);
    return api<PlaceImage[]>(`${base}/${id}/images/`, { method: "POST", body: form });
  },
  removeImage: (id: string, imageId: string) =>
    api<void>(`${base}/${id}/images/${imageId}/`, { method: "DELETE" }),

  menuItems: (id: string) => api<MenuItem[]>(`${base}/${id}/menu-items/`),
  addMenuItem: (id: string, item: MenuItemWrite) =>
    api<MenuItem>(`${base}/${id}/menu-items/`, { method: "POST", body: body(item) }),
  updateMenuItem: (id: string, itemId: string, item: Partial<MenuItemWrite>) =>
    api<MenuItem>(`${base}/${id}/menu-items/${itemId}/`, { method: "PATCH", body: body(item) }),
  removeMenuItem: (id: string, itemId: string) =>
    api<void>(`${base}/${id}/menu-items/${itemId}/`, { method: "DELETE" }),

  activities: (id: string) => api<Activity[]>(`${base}/${id}/activities/`),
  addActivity: (id: string, item: ActivityWrite) =>
    api<Activity>(`${base}/${id}/activities/`, { method: "POST", body: body(item) }),
  updateActivity: (id: string, itemId: string, item: Partial<ActivityWrite>) =>
    api<Activity>(`${base}/${id}/activities/${itemId}/`, { method: "PATCH", body: body(item) }),
  removeActivity: (id: string, itemId: string) =>
    api<void>(`${base}/${id}/activities/${itemId}/`, { method: "DELETE" }),
};

export const businessKeys = {
  places: ["business", "places"] as const,
  place: (id: string) => ["business", "place", id] as const,
  images: (id: string) => ["business", "place", id, "images"] as const,
  menu: (id: string) => ["business", "place", id, "menu"] as const,
  activities: (id: string) => ["business", "place", id, "activities"] as const,
};

export const MENU_SECTIONS: { value: string; label: string }[] = [
  { value: "breakfast", label: "صبحانه" },
  { value: "starter", label: "پیش‌غذا" },
  { value: "main", label: "غذای اصلی" },
  { value: "fast_food", label: "فست‌فود" },
  { value: "side", label: "مخلفات" },
  { value: "dessert", label: "دسر و شیرینی" },
  { value: "hot_drink", label: "نوشیدنی گرم" },
  { value: "cold_drink", label: "نوشیدنی سرد" },
  { value: "other", label: "سایر" },
];
