"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2Icon, StoreIcon, UserIcon } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { FormField, describedBy } from "@/components/forms/form-field";
import { PasswordInput } from "@/components/forms/password-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useRegister } from "@/hooks/use-session";
import { errorMessage } from "@/lib/api/errors";
import { cn } from "@/lib/utils";
import { identifierSchema, passwordSchema } from "@/lib/validation";

import { applyFieldErrors } from "./apply-field-errors";
import { FormAlert } from "./form-alert";
import { useSafeNext } from "./use-safe-next";

const schema = z.object({
  name: z.string().trim().max(120, { error: "نام بیش از حد طولانی است." }).optional(),
  identifier: identifierSchema,
  password: passwordSchema,
});
type Values = z.input<typeof schema>;
type AccountType = "user" | "business_owner";

const ACCOUNT_TYPES: { value: AccountType; title: string; text: string; icon: typeof UserIcon }[] =
  [
    {
      value: "user",
      title: "مسافر / کاربر",
      text: "برنامه‌ریزی سفر و پیدا کردن مکان‌ها",
      icon: UserIcon,
    },
    {
      value: "business_owner",
      title: "صاحب کسب‌وکار",
      text: "ثبت رستوران، کافه یا مرکز تفریحی",
      icon: StoreIcon,
    },
  ];

export function RegisterForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = useSafeNext();
  const registerUser = useRegister();
  const [accountType, setAccountType] = useState<AccountType>(
    params.get("type") === "business" ? "business_owner" : "user",
  );
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<Values, unknown, z.output<typeof schema>>({ resolver: zodResolver(schema) });

  const isBusiness = accountType === "business_owner";

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      await registerUser.mutateAsync({ ...values, role: accountType });
      router.replace(isBusiness ? "/business/dashboard" : next);
      router.refresh();
    } catch (error) {
      setFormError(
        applyFieldErrors(error, setError, ["identifier", "password", "name"]) ??
          errorMessage(error),
      );
    }
  });

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold">
          {isBusiness ? "کسب‌وکارت را ثبت کن" : "ساخت حساب کاربری"}
        </h1>
        <p className="text-muted-foreground">
          {isBusiness
            ? "اول حساب کاربری بساز؛ بعد اطلاعات کسب‌وکارت را مرحله‌به‌مرحله وارد می‌کنی."
            : "رایگان است و کمتر از یک دقیقه طول می‌کشد."}
        </p>
      </header>

      <fieldset>
        <legend className="mb-3 text-sm font-medium">نوع حساب</legend>
        <div role="radiogroup" className="grid grid-cols-2 gap-3">
          {ACCOUNT_TYPES.map((type) => {
            const active = type.value === accountType;
            return (
              <button
                key={type.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setAccountType(type.value)}
                className={cn(
                  "flex flex-col items-start gap-2 rounded-xl border p-3.5 text-start transition-all",
                  active
                    ? "border-primary bg-secondary ring-1 shadow-soft ring-primary"
                    : "border-border hover:border-primary/40 hover:bg-muted/60",
                )}
              >
                <type.icon
                  className={cn("size-5", active ? "text-primary" : "text-muted-foreground")}
                />
                <span className="text-sm font-semibold">{type.title}</span>
                <span className="text-xs leading-5 text-muted-foreground">{type.text}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {formError && <FormAlert message={formError} />}
        <FormField id="name" label="نام و نام خانوادگی" error={errors.name?.message}>
          <Input
            id="name"
            autoComplete="name"
            className="h-11"
            placeholder="مثلاً سارا محمدی"
            aria-invalid={!!errors.name}
            aria-describedby={describedBy("name", errors.name?.message)}
            {...register("name")}
          />
        </FormField>
        <FormField
          id="identifier"
          label="ایمیل یا شماره موبایل"
          error={errors.identifier?.message}
          hint="برای ورود‌های بعدی از همین استفاده می‌کنی."
        >
          <Input
            id="identifier"
            autoComplete="username"
            dir="ltr"
            className="h-11 text-start"
            placeholder="09121234567"
            aria-invalid={!!errors.identifier}
            aria-describedby={describedBy(
              "identifier",
              errors.identifier?.message,
              "برای ورود‌های بعدی از همین استفاده می‌کنی.",
            )}
            {...register("identifier")}
          />
        </FormField>
        <FormField
          id="password"
          label="رمز عبور"
          error={errors.password?.message}
          hint="حداقل ۸ کاراکتر، ترکیبی از حرف و عدد."
        >
          <PasswordInput
            id="password"
            autoComplete="new-password"
            className="h-11"
            aria-invalid={!!errors.password}
            aria-describedby={describedBy(
              "password",
              errors.password?.message,
              "حداقل ۸ کاراکتر، ترکیبی از حرف و عدد.",
            )}
            {...register("password")}
          />
        </FormField>
        <Button
          type="submit"
          size="lg"
          className="h-11 w-full text-base"
          disabled={registerUser.isPending}
        >
          {registerUser.isPending && <Loader2Icon className="animate-spin" />}
          {isBusiness ? "ساخت حساب و ادامه" : "ثبت‌نام"}
        </Button>
        <p className="text-center text-sm text-muted-foreground">
          قبلاً ثبت‌نام کردی؟{" "}
          <Link
            href="/login"
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            وارد شو
          </Link>
        </p>
      </form>
    </div>
  );
}
