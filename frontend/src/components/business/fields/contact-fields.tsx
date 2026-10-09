"use client";

import { useFormContext } from "react-hook-form";

import { Input } from "@/components/ui/input";

import type { PlaceFormInput } from "../schema";
import { Field, aria } from "./field";

export function ContactFields() {
  const {
    register,
    formState: { errors },
  } = useFormContext<PlaceFormInput>();
  const ltr = "h-11 text-start";
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field
        id="phone"
        label="تلفن"
        optional
        hint="با پیش‌شماره، مثل ۰۱۷۳۲۲۲۰۰۱۱"
        error={errors.phone?.message}
      >
        <Input
          dir="ltr"
          inputMode="tel"
          className={ltr}
          placeholder="01732220011"
          {...aria("phone", errors.phone?.message)}
          {...register("phone")}
        />
      </Field>
      <Field id="website" label="وب‌سایت" optional error={errors.website?.message}>
        <Input
          dir="ltr"
          inputMode="url"
          className={ltr}
          placeholder="https://example.ir"
          {...aria("website", errors.website?.message)}
          {...register("website")}
        />
      </Field>
      <Field
        id="instagram"
        label="اینستاگرام"
        optional
        hint="فقط نام کاربری"
        error={errors.instagram?.message}
      >
        <Input
          dir="ltr"
          className={ltr}
          placeholder="cafe.panjereh"
          {...aria("instagram", errors.instagram?.message)}
          {...register("instagram")}
        />
      </Field>
      <Field id="telegram" label="تلگرام" optional error={errors.telegram?.message}>
        <Input
          dir="ltr"
          className={ltr}
          placeholder="cafe_panjereh"
          {...aria("telegram", errors.telegram?.message)}
          {...register("telegram")}
        />
      </Field>
    </div>
  );
}
