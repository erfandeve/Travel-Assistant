"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2Icon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { FormField, describedBy } from "@/components/forms/form-field";
import { PasswordInput } from "@/components/forms/password-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLogin } from "@/hooks/use-session";
import { errorMessage } from "@/lib/api/errors";
import { loginIdentifierSchema } from "@/lib/validation";

import { applyFieldErrors } from "./apply-field-errors";
import { FormAlert } from "./form-alert";
import { useSafeNext } from "./use-safe-next";

const schema = z.object({
  identifier: loginIdentifierSchema,
  password: z.string().min(1, { error: "رمز عبور را وارد کنید." }),
});
type Values = z.input<typeof schema>;

export function LoginForm() {
  const router = useRouter();
  const next = useSafeNext();
  const login = useLogin();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<Values, unknown, z.output<typeof schema>>({ resolver: zodResolver(schema) });

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const user = await login.mutateAsync(values);
      const target = next === "/chat" && user.role === "admin" ? "/admin" : next;
      router.replace(target);
      router.refresh();
    } catch (error) {
      setFormError(
        applyFieldErrors(error, setError, ["identifier", "password"]) ?? errorMessage(error),
      );
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {formError && <FormAlert message={formError} />}
      <FormField
        id="identifier"
        label="ایمیل، شماره موبایل یا نام کاربری"
        error={errors.identifier?.message}
      >
        <Input
          id="identifier"
          autoComplete="username"
          dir="ltr"
          className="h-11 text-start"
          placeholder="09121234567"
          aria-invalid={!!errors.identifier}
          aria-describedby={describedBy("identifier", errors.identifier?.message)}
          {...register("identifier")}
        />
      </FormField>
      <FormField id="password" label="رمز عبور" error={errors.password?.message}>
        <PasswordInput
          id="password"
          autoComplete="current-password"
          className="h-11"
          aria-invalid={!!errors.password}
          aria-describedby={describedBy("password", errors.password?.message)}
          {...register("password")}
        />
      </FormField>
      <Button type="submit" size="lg" className="h-11 w-full text-base" disabled={login.isPending}>
        {login.isPending && <Loader2Icon className="animate-spin" />}
        ورود
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        حساب نداری؟{" "}
        <Link
          href="/register"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          ثبت‌نام کن
        </Link>
      </p>
    </form>
  );
}
