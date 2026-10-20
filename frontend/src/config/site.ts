/**
 * Site-wide configuration. The product name lives in one env var (NEXT_PUBLIC_APP_NAME);
 * the Latin name and common misspellings go into metadata/JSON-LD so «جاجو», «Jaajoo»,
 * «jajoo» and «جا جو» searches all resolve to the site.
 */
export const siteConfig = {
  name: process.env.NEXT_PUBLIC_APP_NAME || "جاجو",
  nameEn: process.env.NEXT_PUBLIC_APP_NAME_EN || "Jaajoo",
  alternateNames: [
    "Jaajoo",
    "jaajoo",
    "Jajoo",
    "jajoo",
    "Jaajo",
    "جا جو",
    "جاجو هوش مصنوعی",
    "Jaajoo AI",
  ],
  tagline: "دستیار هوشمند پیدا کردن کافه، رستوران و تفریح",
  slogan: "جای بعدی‌ات را پیدا کن",
  sloganEn: "Find Your Next Place",
  description:
    "جاجو (Jaajoo) دستیار هوشمند پیدا کردن جاست: بهترین کافه‌ها، رستوران‌ها، اتاق فرار، هتل‌ها، تفریحات و جاذبه‌های گردشگری شهرهای ایران را با منو، قیمت و امتیاز ببین و با هوش مصنوعی برنامه‌ی سفر و گردش با بودجه‌ی خودت بچین.",
  url: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  /** Optional public contact channels; shown on the contact page only when set. */
  contact: {
    email: process.env.NEXT_PUBLIC_CONTACT_EMAIL || "",
    instagram: process.env.NEXT_PUBLIC_INSTAGRAM || "",
    telegram: process.env.NEXT_PUBLIC_TELEGRAM || "",
  },
  keywords: [
    "جاجو",
    "Jaajoo",
    "جاجو هوش مصنوعی",
    "سایت جاجو",
    "کافه در تهران",
    "بهترین کافه تهران",
    "رستوران در تهران",
    "اتاق فرار در تهران",
    "هتل",
    "جاهای دیدنی",
    "تفریحات شهر",
    "کجا بریم",
    "برنامه سفر با هوش مصنوعی",
    "دستیار هوشمند سفر",
  ],
} as const;

export type Role = "user" | "business_owner" | "admin";

export const roleLabels: Record<Role, string> = {
  user: "کاربر",
  business_owner: "صاحب کسب‌وکار",
  admin: "مدیر",
};
