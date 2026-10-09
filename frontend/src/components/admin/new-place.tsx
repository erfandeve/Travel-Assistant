"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";

import { BasicsFields } from "@/components/business/fields/basics-fields";
import { ContactFields } from "@/components/business/fields/contact-fields";
import { HoursEditor } from "@/components/business/fields/hours-editor";
import { LocationFields } from "@/components/business/fields/location-fields";
import {
  emptyPlaceForm,
  placeFormSchema,
  toPlacePayload,
  type PlaceFormInput,
  type PlaceFormValues,
} from "@/components/business/schema";
import { Button } from "@/components/ui/button";
import { adminKeys } from "@/lib/api/admin";
import { businessApi } from "@/lib/api/business";
import { errorMessage } from "@/lib/api/errors";

import { PageHeader } from "./ui";

const SECTIONS = [
  { title: "اطلاعات پایه", node: <BasicsFields /> },
  { title: "موقعیت", node: <LocationFields /> },
  { title: "راه‌های ارتباطی", node: <ContactFields /> },
  { title: "ساعت کاری", node: <HoursEditor /> },
];

/** Admins create places directly (approved, no owner); photos & menu are added in the editor. */
export function NewPlaceForm() {
  const router = useRouter();
  const qc = useQueryClient();
  const form = useForm<PlaceFormInput, unknown, PlaceFormValues>({
    resolver: zodResolver(placeFormSchema),
    defaultValues: emptyPlaceForm,
  });

  const submit = () =>
    form.handleSubmit(
      async (values) => {
        try {
          const place = await businessApi.create(toPlacePayload(values));
          qc.invalidateQueries({ queryKey: adminKeys.allPlaces });
          toast.success("مکان ساخته شد؛ حالا عکس‌ها و منو را اضافه کنید.");
          router.push(`/admin/places/${place.id}`);
        } catch (e) {
          toast.error(errorMessage(e));
        }
      },
      () => toast.error("بعضی فیلدها نادرست است."),
    )();

  return (
    <div>
      <PageHeader
        title="مکان جدید"
        description="مکانی که مدیر می‌سازد بلافاصله تأییدشده است و مالک ندارد."
      />
      <FormProvider {...form}>
        <div className="space-y-6">
          {SECTIONS.map((s) => (
            <section
              key={s.title}
              className="rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-7"
            >
              <h2 className="mb-5 text-lg font-bold">{s.title}</h2>
              {s.node}
            </section>
          ))}
          <div className="flex justify-end">
            <Button size="lg" onClick={() => void submit()} disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting && <Loader2Icon className="animate-spin" />}
              ساخت مکان و ادامه
            </Button>
          </div>
        </div>
      </FormProvider>
    </div>
  );
}
