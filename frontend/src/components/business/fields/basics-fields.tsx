"use client";

import { useQuery } from "@tanstack/react-query";
import { CheckIcon } from "lucide-react";
import { Controller, useFormContext } from "react-hook-form";

import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { placesApi } from "@/lib/api/places";
import type { Category, Tag } from "@/lib/api/types";
import { toFaDigits } from "@/lib/format";
import { cn } from "@/lib/utils";

import type { PlaceFormInput } from "../schema";
import { Field, aria } from "./field";
import { TomanInput } from "./toman-input";

const TAG_GROUPS: { kind: Tag["kind"]; label: string }[] = [
  { kind: "cuisine", label: "نوع غذا" },
  { kind: "feature", label: "امکانات" },
  { kind: "vibe", label: "حال‌وهوا" },
  { kind: "product", label: "محصولات و خدمات (فروشگاه‌ها)" },
];

const PRICE_LEVELS = [
  { value: 1, label: "اقتصادی" },
  { value: 2, label: "متوسط" },
  { value: 3, label: "گران" },
  { value: 4, label: "لوکس" },
];

export function useTaxonomy() {
  const categories = useQuery({
    queryKey: ["categories"],
    queryFn: placesApi.categories,
    staleTime: 600_000,
  });
  const tags = useQuery({ queryKey: ["tags"], queryFn: placesApi.tags, staleTime: 600_000 });
  return { categories: categories.data ?? [], tags: tags.data ?? [] };
}

function categoryGroups(categories: Category[]) {
  const roots = categories.filter((c) => !c.parent);
  return roots.map((root) => ({
    root,
    children: categories.filter((c) => c.parent === root.slug),
  }));
}

export function BasicsFields() {
  const {
    register,
    control,
    watch,
    formState: { errors },
  } = useFormContext<PlaceFormInput>();
  const { categories, tags } = useTaxonomy();
  const selectedTags = watch("tags");

  return (
    <div className="grid gap-5">
      <Field id="name" label="نام کسب‌وکار" error={errors.name?.message}>
        <Input
          className="h-11"
          placeholder="مثلاً کافه پنجره"
          {...aria("name", errors.name?.message)}
          {...register("name")}
        />
      </Field>

      <Field id="category" label="دسته‌بندی" error={errors.category?.message}>
        <Controller
          control={control}
          name="category"
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger id="category" className="h-11 w-full" aria-invalid={!!errors.category}>
                <SelectValue placeholder="انتخاب دسته‌بندی" />
              </SelectTrigger>
              <SelectContent>
                {categoryGroups(categories).map(({ root, children }) => (
                  <SelectGroup key={root.slug}>
                    <SelectLabel>{root.name}</SelectLabel>
                    <SelectItem value={root.slug}>{root.name} (عمومی)</SelectItem>
                    {children.map((c) => (
                      <SelectItem key={c.slug} value={c.slug}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </Field>

      <fieldset className="grid gap-3">
        <legend className="mb-1 text-sm font-medium">
          تگ‌ها{" "}
          <span className="text-xs font-normal text-muted-foreground">
            (تا ۱۵ مورد — به هوش مصنوعی کمک می‌کند شما را درست پیشنهاد دهد)
          </span>
        </legend>
        <Controller
          control={control}
          name="tags"
          render={({ field }) => (
            <div className="space-y-3">
              {TAG_GROUPS.map((group) => (
                <div key={group.kind} className="space-y-1.5">
                  <p className="text-xs text-muted-foreground">{group.label}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {tags
                      .filter((t) => t.kind === group.kind)
                      .map((tag) => {
                        const active = field.value.includes(tag.slug);
                        return (
                          <button
                            key={tag.slug}
                            type="button"
                            aria-pressed={active}
                            onClick={() =>
                              field.onChange(
                                active
                                  ? field.value.filter((t) => t !== tag.slug)
                                  : [...field.value, tag.slug],
                              )
                            }
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-sm transition-colors",
                              active
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border bg-card hover:border-primary/50",
                            )}
                          >
                            {active && <CheckIcon className="size-3.5" aria-hidden />}
                            {tag.name}
                          </button>
                        );
                      })}
                  </div>
                </div>
              ))}
            </div>
          )}
        />
        <p className={cn("text-xs", errors.tags ? "text-destructive" : "text-muted-foreground")}>
          {errors.tags?.message ?? `${toFaDigits(selectedTags.length)} تگ انتخاب شده`}
        </p>
      </fieldset>

      <Field
        id="short_description"
        label="معرفی کوتاه"
        hint="یک جمله که در کارت مکان نمایش داده می‌شود."
        error={errors.short_description?.message}
      >
        <Input
          className="h-11"
          maxLength={200}
          {...aria("short_description", errors.short_description?.message)}
          {...register("short_description")}
        />
      </Field>

      <Field id="description" label="توضیحات" optional error={errors.description?.message}>
        <Textarea
          rows={4}
          {...aria("description", errors.description?.message)}
          {...register("description")}
        />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">سطح قیمت</legend>
          <Controller
            control={control}
            name="price_level"
            render={({ field }) => (
              <div role="radiogroup" className="grid grid-cols-4 gap-1.5">
                {PRICE_LEVELS.map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    role="radio"
                    aria-checked={field.value === p.value}
                    onClick={() => field.onChange(p.value)}
                    className={cn(
                      "rounded-lg border px-1 py-2 text-xs transition-colors",
                      field.value === p.value
                        ? "border-primary bg-secondary font-semibold text-secondary-foreground"
                        : "border-border hover:border-primary/50",
                    )}
                  >
                    <span className="block text-sm" aria-hidden>
                      {"$".repeat(p.value)}
                    </span>
                    {p.label}
                  </button>
                ))}
              </div>
            )}
          />
        </fieldset>
        <Field
          id="avg_cost_per_person"
          label="میانگین هزینه‌ی هر نفر"
          hint="برای برنامه‌ریزی بودجه توسط هوش مصنوعی استفاده می‌شود؛ برای ورود رایگان ۰ بگذارید."
          error={errors.avg_cost_per_person?.message}
        >
          <Controller
            control={control}
            name="avg_cost_per_person"
            render={({ field }) => (
              <TomanInput
                {...aria("avg_cost_per_person", errors.avg_cost_per_person?.message)}
                value={field.value as string}
                onChange={field.onChange}
                onBlur={field.onBlur}
                placeholder="۳۵۰٬۰۰۰"
              />
            )}
          />
        </Field>
      </div>
    </div>
  );
}
