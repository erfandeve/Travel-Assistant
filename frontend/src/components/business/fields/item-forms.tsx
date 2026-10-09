"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2Icon, PlusIcon, StarIcon } from "lucide-react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { MENU_SECTIONS } from "@/lib/api/business";
import { toEnDigits } from "@/lib/format";

import { tomanSchema } from "../schema";
import { Field, aria } from "./field";
import { ImagePicker } from "./image-picker";
import { TomanInput } from "./toman-input";

const optionalInt = z.preprocess((v) => {
  const s = toEnDigits(String(v ?? "")).replace(/[^\d]/g, "");
  return s === "" ? null : Number(s);
}, z.number().int().min(0).max(10_000).nullable());

const menuSchema = z.object({
  name: z.string().trim().min(2, { error: "نام را وارد کنید." }).max(120),
  description: z.string().trim().max(300),
  price: tomanSchema,
  section: z.string().min(1),
  is_signature: z.boolean(),
  image: z.instanceof(File).nullable(),
});

const activitySchema = z.object({
  name: z.string().trim().min(2, { error: "نام را وارد کنید." }).max(120),
  description: z.string().trim().max(400),
  price: tomanSchema,
  price_unit: z.string().trim().max(40),
  duration_minutes: optionalInt,
  min_age: optionalInt,
  image: z.instanceof(File).nullable(),
});

export type MenuItemValues = z.output<typeof menuSchema>;
export type ActivityValues = z.output<typeof activitySchema>;

interface FormProps<T> {
  onSubmit: (values: T) => Promise<void> | void;
  submitLabel?: string;
  defaultSection?: string;
}

export function MenuItemForm({
  onSubmit,
  submitLabel = "افزودن به منو",
  defaultSection = "main",
}: FormProps<MenuItemValues>) {
  const form = useForm<z.input<typeof menuSchema>, unknown, MenuItemValues>({
    resolver: zodResolver(menuSchema),
    defaultValues: {
      name: "",
      description: "",
      price: "",
      section: defaultSection,
      is_signature: false,
      image: null,
    },
  });
  const { register, control, handleSubmit, reset, formState } = form;
  const e = formState.errors;

  return (
    <form
      noValidate
      onSubmit={(ev) => {
        ev.stopPropagation(); // nested inside the wizard's form
        void handleSubmit(async (values) => {
          await onSubmit(values);
          reset({
            name: "",
            description: "",
            price: "",
            section: values.section,
            is_signature: false,
            image: null,
          });
        })(ev);
      }}
      className="grid gap-4 rounded-2xl border border-dashed border-border p-4 sm:grid-cols-[1fr_auto]"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="menu-name" label="نام غذا یا نوشیدنی" error={e.name?.message}>
          <Input className="h-10" {...aria("menu-name", e.name?.message)} {...register("name")} />
        </Field>
        <Field id="menu-price" label="قیمت" error={e.price?.message}>
          <Controller
            control={control}
            name="price"
            render={({ field }) => (
              <TomanInput
                {...aria("menu-price", e.price?.message)}
                className="h-10"
                value={field.value as string}
                onChange={field.onChange}
              />
            )}
          />
        </Field>
        <Field id="menu-section" label="بخش منو">
          <Controller
            control={control}
            name="section"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="menu-section" className="h-10 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MENU_SECTIONS.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </Field>
        <Field id="menu-desc" label="توضیح کوتاه" optional>
          <Input className="h-10" {...register("description")} id="menu-desc" />
        </Field>
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <Controller
            control={control}
            name="is_signature"
            render={({ field }) => (
              <Switch checked={field.value} onCheckedChange={field.onChange} />
            )}
          />
          <StarIcon className="size-4 text-saffron" aria-hidden /> غذای شاخص (بهترین غذای شما)
        </label>
      </div>
      <div className="flex flex-col justify-between gap-3">
        <Controller
          control={control}
          name="image"
          render={({ field }) => (
            <ImagePicker label="عکس" aspect="square" file={field.value} onChange={field.onChange} />
          )}
        />
        <Button type="submit" disabled={formState.isSubmitting}>
          {formState.isSubmitting ? <Loader2Icon className="animate-spin" /> : <PlusIcon />}
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

export function ActivityForm({
  onSubmit,
  submitLabel = "افزودن فعالیت",
}: FormProps<ActivityValues>) {
  const form = useForm<z.input<typeof activitySchema>, unknown, ActivityValues>({
    resolver: zodResolver(activitySchema),
    defaultValues: {
      name: "",
      description: "",
      price: "",
      price_unit: "هر نفر",
      duration_minutes: "",
      min_age: "",
      image: null,
    },
  });
  const { register, control, handleSubmit, reset, formState } = form;
  const e = formState.errors;

  return (
    <form
      noValidate
      onSubmit={(ev) => {
        ev.stopPropagation();
        void handleSubmit(async (values) => {
          await onSubmit(values);
          reset();
        })(ev);
      }}
      className="grid gap-4 rounded-2xl border border-dashed border-border p-4 sm:grid-cols-[1fr_auto]"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id="act-name"
          label="نام فعالیت"
          hint="مثل بولینگ، سانس استخر، اتاق فرار"
          error={e.name?.message}
        >
          <Input className="h-10" {...aria("act-name", e.name?.message)} {...register("name")} />
        </Field>
        <Field id="act-price" label="قیمت" hint="برای رایگان ۰ بگذارید" error={e.price?.message}>
          <Controller
            control={control}
            name="price"
            render={({ field }) => (
              <TomanInput
                {...aria("act-price", e.price?.message)}
                className="h-10"
                value={field.value as string}
                onChange={field.onChange}
              />
            )}
          />
        </Field>
        <Field id="act-unit" label="واحد قیمت" hint="مثل «هر نفر» یا «هر ساعت هر میز»">
          <Input className="h-10" id="act-unit" {...register("price_unit")} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field id="act-duration" label="مدت (دقیقه)" optional error={e.duration_minutes?.message}>
            <Input
              className="h-10"
              inputMode="numeric"
              dir="ltr"
              id="act-duration"
              {...register("duration_minutes")}
            />
          </Field>
          <Field id="act-age" label="حداقل سن" optional error={e.min_age?.message}>
            <Input
              className="h-10"
              inputMode="numeric"
              dir="ltr"
              id="act-age"
              {...register("min_age")}
            />
          </Field>
        </div>
        <Field id="act-desc" label="توضیح کوتاه" optional className="sm:col-span-2">
          <Input className="h-10" id="act-desc" {...register("description")} />
        </Field>
      </div>
      <div className="flex flex-col justify-between gap-3">
        <Controller
          control={control}
          name="image"
          render={({ field }) => (
            <ImagePicker label="عکس" aspect="square" file={field.value} onChange={field.onChange} />
          )}
        />
        <Button type="submit" disabled={formState.isSubmitting}>
          {formState.isSubmitting ? <Loader2Icon className="animate-spin" /> : <PlusIcon />}
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
