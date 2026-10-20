"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2Icon, Loader2Icon, SendIcon } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { FormAlert } from "@/components/auth/form-alert";
import { aria, Field } from "@/components/business/fields/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { sendContactMessage } from "@/lib/api/admin";
import { errorMessage } from "@/lib/api/errors";

const schema = z.object({
  name: z.string().trim().min(2, "نام خود را وارد کنید.").max(80),
  contact: z.string().trim().min(5, "ایمیل یا شماره موبایل را وارد کنید.").max(120),
  subject: z.string().trim().max(120),
  message: z.string().trim().min(10, "پیام باید حداقل ۱۰ نویسه باشد.").max(3000),
  website: z.string(),
});
type Values = z.infer<typeof schema>;

export function ContactForm() {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", contact: "", subject: "", message: "", website: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      await sendContactMessage(values);
      reset();
      setSent(true);
    } catch (e) {
      setError(errorMessage(e));
    }
  });

  if (sent) {
    return (
      <div
        className="flex flex-col items-center gap-3 rounded-2xl border border-success/30 bg-success/10 p-8 text-center"
        role="status"
      >
        <CheckCircle2Icon className="size-10 text-success" aria-hidden />
        <p className="text-lg font-bold">پیامت رسید، ممنون!</p>
        <p className="text-sm text-muted-foreground">
          در اولین فرصت از همان راه ارتباطی جواب می‌دهیم.
        </p>
        <Button variant="outline" onClick={() => setSent(false)}>
          ارسال پیام دیگر
        </Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="grid gap-5 rounded-2xl border border-border bg-card p-5 shadow-soft sm:p-6"
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="contact-name" label="نام" error={errors.name?.message}>
          <Input
            className="h-11"
            autoComplete="name"
            {...aria("contact-name", errors.name?.message)}
            {...register("name")}
          />
        </Field>
        <Field id="contact-contact" label="ایمیل یا شماره موبایل" error={errors.contact?.message}>
          <Input
            className="h-11 text-left"
            dir="ltr"
            autoComplete="email"
            {...aria("contact-contact", errors.contact?.message)}
            {...register("contact")}
          />
        </Field>
      </div>
      <Field id="contact-subject" label="موضوع" optional error={errors.subject?.message}>
        <Input
          className="h-11"
          placeholder="مثلاً همکاری، ثبت کسب‌وکار، گزارش اطلاعات نادرست"
          {...aria("contact-subject", errors.subject?.message)}
          {...register("subject")}
        />
      </Field>
      <Field id="contact-message" label="پیام" error={errors.message?.message}>
        <Textarea
          rows={6}
          {...aria("contact-message", errors.message?.message)}
          {...register("message")}
        />
      </Field>
      {/* Honeypot for bots — hidden from people and assistive tech. */}
      <input
        type="text"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden
        className="hidden"
        {...register("website")}
      />
      {error && <FormAlert message={error} />}
      <Button type="submit" size="lg" disabled={isSubmitting} className="justify-self-start">
        {isSubmitting ? <Loader2Icon className="animate-spin" /> : <SendIcon />}
        ارسال پیام
      </Button>
    </form>
  );
}
