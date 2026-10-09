import { z } from "zod";

import { toEnDigits } from "./format";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MOBILE_RE = /^(?:\+98|0098|98|0)?9\d{9}$/;

const USERNAME_RE = /^[a-z][a-z0-9_.]{2,29}$/i;

/** Login: email, Iranian mobile number (Persian or Latin digits) or username. */
export const loginIdentifierSchema = z
  .string()
  .trim()
  .min(1, { error: "ایمیل، شماره موبایل یا نام کاربری را وارد کنید." })
  .refine(
    (value) => {
      const v = toEnDigits(value).replace(/[\s-]/g, "");
      if (v.includes("@")) return EMAIL_RE.test(v);
      if (/^[\d+()]+$/.test(v)) return MOBILE_RE.test(v);
      return USERNAME_RE.test(v);
    },
    { error: "ایمیل، شماره موبایل یا نام کاربری معتبر نیست." },
  )
  .transform((value) => toEnDigits(value).replace(/[\s-]/g, ""));

/** Sign-up: email or Iranian mobile number (Persian or Latin digits). */
export const identifierSchema = z
  .string()
  .trim()
  .min(1, { error: "ایمیل یا شماره موبایل را وارد کنید." })
  .refine(
    (value) => {
      const v = toEnDigits(value).replace(/[\s-]/g, "");
      return v.includes("@") ? EMAIL_RE.test(v) : MOBILE_RE.test(v);
    },
    { error: "ایمیل یا شماره موبایل معتبر نیست." },
  )
  .transform((value) => toEnDigits(value).replace(/[\s-]/g, ""));

export const passwordSchema = z
  .string()
  .min(8, { error: "رمز عبور باید حداقل ۸ کاراکتر باشد." })
  .max(128, { error: "رمز عبور بیش از حد طولانی است." });
