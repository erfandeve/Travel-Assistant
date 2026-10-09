"use client";

import { useQuery } from "@tanstack/react-query";
import { MapPinIcon } from "lucide-react";
import dynamic from "next/dynamic";
import { Controller, useFormContext } from "react-hook-form";

import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { placesApi } from "@/lib/api/places";
import { toFaDigits } from "@/lib/format";

import type { PlaceFormInput } from "../schema";
import { Field, aria } from "./field";

const MapPicker = dynamic(() => import("./map-picker"), {
  ssr: false,
  loading: () => <Skeleton className="h-72 w-full rounded-2xl" />,
});

const IRAN_CENTER = { lat: 35.6892, lng: 51.389 };

export function LocationFields() {
  const {
    register,
    control,
    watch,
    setValue,
    formState: { errors },
  } = useFormContext<PlaceFormInput>();
  const province = watch("province");
  const citySlug = watch("city");
  const lat = watch("latitude");
  const lng = watch("longitude");

  const provinces = useQuery({
    queryKey: ["provinces"],
    queryFn: placesApi.provinces,
    staleTime: 3_600_000,
  });
  const cities = useQuery({
    queryKey: ["cities", province],
    queryFn: () => placesApi.cities({ province }),
    enabled: Boolean(province),
    staleTime: 3_600_000,
  });
  const city = cities.data?.find((c) => c.slug === citySlug);
  const fallbackCenter =
    city?.latitude != null && city.longitude != null
      ? { lat: city.latitude, lng: city.longitude }
      : IRAN_CENTER;

  return (
    <div className="grid gap-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="province" label="استان" error={errors.province?.message}>
          <Controller
            control={control}
            name="province"
            render={({ field }) => (
              <Select
                value={field.value}
                onValueChange={(v) => {
                  field.onChange(v);
                  setValue("city", "", { shouldValidate: false });
                }}
              >
                <SelectTrigger
                  id="province"
                  className="h-11 w-full"
                  aria-invalid={!!errors.province}
                >
                  <SelectValue placeholder="انتخاب استان" />
                </SelectTrigger>
                <SelectContent>
                  {provinces.data?.map((p) => (
                    <SelectItem key={p.slug} value={p.slug}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </Field>
        <Field id="city" label="شهر" error={errors.city?.message}>
          <Controller
            control={control}
            name="city"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange} disabled={!province}>
                <SelectTrigger id="city" className="h-11 w-full" aria-invalid={!!errors.city}>
                  <SelectValue placeholder={province ? "انتخاب شهر" : "اول استان را انتخاب کنید"} />
                </SelectTrigger>
                <SelectContent>
                  {cities.data?.map((c) => (
                    <SelectItem key={c.slug} value={c.slug}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </Field>
      </div>

      <Field id="address" label="آدرس کامل" error={errors.address?.message}>
        <Input
          className="h-11"
          placeholder="خیابان، کوچه، پلاک"
          {...aria("address", errors.address?.message)}
          {...register("address")}
        />
      </Field>

      <div className="space-y-2">
        <p className="text-sm font-medium">
          موقعیت روی نقشه{" "}
          <span className="text-xs font-normal text-muted-foreground">
            (روی نقشه بزنید یا نشانگر را بکشید)
          </span>
        </p>
        <MapPicker
          value={lat != null && lng != null ? { lat, lng } : null}
          fallbackCenter={fallbackCenter}
          onChange={({ lat: la, lng: ln }) => {
            setValue("latitude", Math.round(la * 1e6) / 1e6, { shouldDirty: true });
            setValue("longitude", Math.round(ln * 1e6) / 1e6, { shouldDirty: true });
          }}
        />
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <MapPinIcon className="size-3.5" aria-hidden />
          {lat != null && lng != null ? (
            <span className="ltr">{toFaDigits(`${lat.toFixed(5)}, ${lng.toFixed(5)}`)}</span>
          ) : (
            "هنوز نقطه‌ای انتخاب نشده (اختیاری، ولی به مسیریابی کاربران کمک زیادی می‌کند)."
          )}
        </p>
      </div>
    </div>
  );
}
