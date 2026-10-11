/**
 * Site-wide configuration. The product name lives in one env var (NEXT_PUBLIC_APP_NAME);
 * the Latin brand name is used for SEO so both «فایندو» and «Fyndo» searches find the site.
 */
export const siteConfig = {
  name: process.env.NEXT_PUBLIC_APP_NAME || "فایندو",
  nameEn: process.env.NEXT_PUBLIC_APP_NAME_EN || "Fyndo",
  tagline: "دستیار هوشمند سفر و کشف مکان‌ها",
  slogan: "بهتر کشف کن، هوشمندتر سفر کن",
  description:
    "فایندو (Fyndo) دستیار هوشمند سفر است: بهترین کافه‌ها، رستوران‌ها، تفریحات و جاذبه‌های شهرهای ایران را با هوش مصنوعی پیدا کن و برنامه‌ی سفر روزبه‌روز با بودجه‌ی خودت بچین.",
  url: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  keywords: [
    "فایندو",
    "Fyndo",
    "fyndo",
    "فایندو هوش مصنوعی",
    "دستیار هوشمند سفر",
    "هوش مصنوعی سفر",
    "برنامه ریزی سفر",
    "برنامه سفر با هوش مصنوعی",
    "بهترین کافه",
    "بهترین رستوران",
    "جاهای دیدنی",
    "تفریحات شهر",
    "سفر به گرگان",
    "رستوران تهران",
  ],
} as const;

export type Role = "user" | "business_owner" | "admin";

export const roleLabels: Record<Role, string> = {
  user: "کاربر",
  business_owner: "صاحب کسب‌وکار",
  admin: "مدیر",
};
