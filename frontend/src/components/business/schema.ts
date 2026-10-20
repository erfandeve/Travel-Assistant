import { z } from "zod";

import type { DayKey, OpeningHours } from "@/lib/api/types";
import { toEnDigits } from "@/lib/format";

export const DAYS: { key: DayKey; label: string }[] = [
  { key: "sat", label: "شنبه" },
  { key: "sun", label: "یکشنبه" },
  { key: "mon", label: "دوشنبه" },
  { key: "tue", label: "سه‌شنبه" },
  { key: "wed", label: "چهارشنبه" },
  { key: "thu", label: "پنجشنبه" },
  { key: "fri", label: "جمعه" },
];

/** Accepts Persian/Arabic digits and thousand separators: "۱۲۰٬۰۰۰" → 120000. */
export const tomanSchema = z.preprocess(
  (v) => {
    if (typeof v === "number") return v;
    const clean = toEnDigits(String(v ?? "")).replace(/[^\d]/g, "");
    return clean === "" ? undefined : Number(clean);
  },
  z
    .number({ error: "مبلغ را به تومان وارد کنید." })
    .int()
    .min(0, { error: "مبلغ نمی‌تواند منفی باشد." })
    .max(1_000_000_000, { error: "مبلغ بیش از حد بزرگ است." }),
);

const optionalUrl = z
  .string()
  .trim()
  .refine((v) => !v || /^https?:\/\/\S+\.\S+/.test(v), {
    error: "آدرس وب‌سایت باید با http:// یا https:// شروع شود.",
  });

const phone = z
  .string()
  .trim()
  .transform((v) => toEnDigits(v).replace(/[\s-]/g, ""))
  .refine((v) => !v || /^0\d{9,10}$/.test(v), {
    error: "شماره تلفن معتبر نیست. نمونه: ۰۱۷۳۲۲۲۰۰۱۱",
  });

const handle = z
  .string()
  .trim()
  .transform((v) =>
    v
      .replace(/^@/, "")
      .replace(/^https?:\/\/(www\.)?(instagram\.com|t\.me)\//, "")
      .replace(/\/$/, ""),
  )
  .refine((v) => !v || /^[A-Za-z0-9._]{2,60}$/.test(v), { error: "نام کاربری معتبر نیست." });

export const placeFormSchema = z.object({
  // Basics
  name: z.string().trim().min(2, { error: "نام کسب‌وکار را وارد کنید." }).max(120),
  category: z.string().min(1, { error: "دسته‌بندی را انتخاب کنید." }),
  tags: z.array(z.string()).max(15, { error: "حداکثر ۱۵ تگ انتخاب کنید." }),
  short_description: z.string().trim().max(200, { error: "معرفی کوتاه حداکثر ۲۰۰ کاراکتر است." }),
  description: z.string().trim().max(3000),
  price_level: z.number().int().min(1).max(4),
  avg_cost_per_person: tomanSchema,
  // Location
  province: z.string().min(1, { error: "استان را انتخاب کنید." }),
  city: z.string().min(1, { error: "شهر را انتخاب کنید." }),
  address: z.string().trim().min(5, { error: "آدرس کامل را بنویسید." }).max(300),
  latitude: z.number().nullable(),
  longitude: z.number().nullable(),
  // Contact
  phone,
  website: optionalUrl,
  instagram: handle,
  telegram: handle,
  // Hours
  opening_hours: z.record(z.string(), z.array(z.tuple([z.string(), z.string()]))),
  hours_note: z.string().trim().max(200),
  // Full menu outside the site (shown next to the up-to-7 highlighted items)
  menu_url: optionalUrl,
});

export type PlaceFormInput = z.input<typeof placeFormSchema>;
export type PlaceFormValues = z.output<typeof placeFormSchema>;

export const STEP_FIELDS = {
  basics: [
    "name",
    "category",
    "tags",
    "short_description",
    "description",
    "price_level",
    "avg_cost_per_person",
  ],
  location: ["province", "city", "address", "latitude", "longitude"],
  contact: ["phone", "website", "instagram", "telegram"],
  hours: ["opening_hours", "hours_note"],
  items: ["menu_url"],
} as const satisfies Record<string, readonly (keyof PlaceFormInput)[]>;

export const DEFAULT_HOURS: OpeningHours = Object.fromEntries(
  DAYS.map((d) => [d.key, [["10:00", "22:00"]]]),
) as OpeningHours;

export const emptyPlaceForm: PlaceFormInput = {
  name: "",
  category: "",
  tags: [],
  short_description: "",
  description: "",
  price_level: 2,
  avg_cost_per_person: "",
  province: "",
  city: "",
  address: "",
  latitude: null,
  longitude: null,
  phone: "",
  website: "",
  instagram: "",
  telegram: "",
  opening_hours: DEFAULT_HOURS as Record<string, [string, string][]>,
  hours_note: "",
  menu_url: "",
};

/** Payload for POST/PATCH /manage/places/ (province is derived from the city server-side). */
export function toPlacePayload(values: PlaceFormValues) {
  const { province: _province, ...rest } = values;
  void _province;
  return { ...rest, opening_hours: values.opening_hours as OpeningHours };
}

// --- Menu items & activities drafts (kept outside react-hook-form; they carry Files) ----------

export interface MenuDraft {
  key: string;
  name: string;
  description: string;
  price: number;
  section: string;
  is_signature: boolean;
  image: File | null;
}

export interface ActivityDraft {
  key: string;
  name: string;
  description: string;
  price: number;
  price_unit: string;
  duration_minutes: number | null;
  min_age: number | null;
  image: File | null;
}

export const MAX_IMAGE_MB = 5;
export const ACCEPTED_IMAGES = "image/jpeg,image/png,image/webp";

export function validateImageFile(file: File): string | null {
  if (!ACCEPTED_IMAGES.split(",").includes(file.type)) return "فقط تصاویر JPG، PNG یا WebP.";
  if (file.size > MAX_IMAGE_MB * 1024 * 1024) return `حجم هر تصویر حداکثر ${MAX_IMAGE_MB} مگابایت.`;
  return null;
}

// --- Listing limits (mirror backend MENU_ITEMS_LIMIT / SHOP_ITEMS_LIMIT) -----------------------

export const MENU_ITEMS_LIMIT = 7;
export const SHOP_ITEMS_LIMIT = 10;

/** null = unlimited (entertainment, lodging, nature, culture). */
export function itemLimitsForKind(kind: string | undefined) {
  return { menu: MENU_ITEMS_LIMIT, activities: kind === "shopping" ? SHOP_ITEMS_LIMIT : null };
}
