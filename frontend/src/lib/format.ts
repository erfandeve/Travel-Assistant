/** Locale helpers: Persian digits, Toman prices and Jalali (Solar Hijri) dates. */

const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

export function toFaDigits(input: string | number | null | undefined): string {
  if (input === null || input === undefined) return "";
  return String(input).replace(/\d/g, (d) => FA_DIGITS[Number(d)]);
}

export function toEnDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
}

const numberFormatter = new Intl.NumberFormat("fa-IR");

/** 1250000 → «۱٬۲۵۰٬۰۰۰» */
export function formatNumber(value: number): string {
  return numberFormatter.format(value);
}

/** 1250000 → «۱٬۲۵۰٬۰۰۰ تومان» */
export function formatToman(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${formatNumber(Math.round(value))} تومان`;
}

/** Compact form for tight spaces: 1250000 → «۱٫۳ میلیون تومان» */
export function formatTomanCompact(value: number): string {
  const abs = Math.abs(value);
  const fmt = (n: number) => new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 1 }).format(n);
  if (abs >= 1_000_000_000) return `${fmt(value / 1_000_000_000)} میلیارد تومان`;
  if (abs >= 1_000_000) return `${fmt(value / 1_000_000)} میلیون تومان`;
  if (abs >= 1_000) return `${fmt(value / 1_000)} هزار تومان`;
  return formatToman(value);
}

const TEHRAN_TZ = "Asia/Tehran";

const jalaliDate = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  year: "numeric",
  month: "long",
  day: "numeric",
  timeZone: TEHRAN_TZ,
});

const jalaliDateTime = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  year: "numeric",
  month: "long",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: TEHRAN_TZ,
});

const timeOnly = new Intl.DateTimeFormat("fa-IR", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: TEHRAN_TZ,
});

function toDate(value: string | number | Date): Date {
  return value instanceof Date ? value : new Date(value);
}

/** «۱۷ مهر ۱۴۰۵» */
export function formatJalaliDate(value: string | number | Date): string {
  return jalaliDate.format(toDate(value));
}

/** «۱۷ مهر ۱۴۰۵، ۱۸:۳۰» */
export function formatJalaliDateTime(value: string | number | Date): string {
  return jalaliDateTime.format(toDate(value));
}

export function formatTime(value: string | number | Date): string {
  return timeOnly.format(toDate(value));
}

const relative = new Intl.RelativeTimeFormat("fa-IR", { numeric: "auto" });

/** «۵ دقیقه پیش»، «دیروز» … falls back to a Jalali date after a week. */
export function formatRelative(value: string | number | Date, now = Date.now()): string {
  const diffSec = Math.round((toDate(value).getTime() - now) / 1000);
  const abs = Math.abs(diffSec);
  if (abs < 45) return "همین الان";
  if (abs < 3600) return relative.format(Math.round(diffSec / 60), "minute");
  if (abs < 86400) return relative.format(Math.round(diffSec / 3600), "hour");
  if (abs < 7 * 86400) return relative.format(Math.round(diffSec / 86400), "day");
  return formatJalaliDate(value);
}

/** 4.8 → «۴٫۸» (Persian digits and decimal separator). */
export function formatDecimal(value: number, fractionDigits = 1): string {
  return new Intl.NumberFormat("fa-IR", {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
    useGrouping: false,
  }).format(value);
}
