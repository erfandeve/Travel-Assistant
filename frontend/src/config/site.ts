/**
 * Site-wide configuration. The product name lives in exactly one env var
 * (NEXT_PUBLIC_APP_NAME) so it can be changed without touching code.
 */
export const siteConfig = {
  name: process.env.NEXT_PUBLIC_APP_NAME || "سفرنما",
  tagline: "دستیار هوشمند سفر و معرفی مکان‌ها",
  description:
    "با هوش مصنوعی برنامه‌ی سفر بچینید و بهترین رستوران‌ها، کافه‌ها و تفریحات هر شهر ایران را پیدا کنید.",
  url: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
} as const;

export type Role = "user" | "business_owner" | "admin";

export const roleLabels: Record<Role, string> = {
  user: "کاربر",
  business_owner: "صاحب کسب‌وکار",
  admin: "مدیر",
};
