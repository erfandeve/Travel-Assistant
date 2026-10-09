"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2Icon, SaveIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { FormAlert } from "@/components/auth/form-alert";
import { ImagePicker } from "@/components/business/fields/image-picker";
import { PasswordInput } from "@/components/forms/password-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { roleLabels } from "@/config/site";
import { SESSION_KEY, useSession } from "@/hooks/use-session";
import { api } from "@/lib/api/client";
import { ApiError, errorMessage, toApiError } from "@/lib/api/errors";
import type { User } from "@/lib/api/types";
import { formatJalaliDate, toEnDigits } from "@/lib/format";

export function ProfileSettings() {
  const { user, isLoading } = useSession();
  if (isLoading || !user) return <Skeleton className="h-96 rounded-3xl" />;
  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">تنظیمات پروفایل</h1>
        <p className="text-sm text-muted-foreground">
          {roleLabels[user.role]} · عضو از {formatJalaliDate(user.date_joined)}
        </p>
      </header>
      <ProfileForm key={user.id} user={user} />
      <PasswordForm />
    </div>
  );
}

function ProfileForm({ user }: { user: User }) {
  const qc = useQueryClient();
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email ?? "");
  const [phone, setPhone] = useState(user.phone ?? "");
  const [avatar, setAvatar] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const save = useMutation({
    mutationFn: () => {
      const form = new FormData();
      form.append("name", name.trim());
      form.append("email", email.trim());
      form.append("phone", toEnDigits(phone.trim()));
      if (avatar) form.append("avatar", avatar);
      return api<User>("/auth/me/", { method: "PATCH", body: form });
    },
    onSuccess: (updated) => {
      qc.setQueryData(SESSION_KEY, updated);
      setAvatar(null);
      setErrors({});
      toast.success("پروفایل ذخیره شد.");
    },
    onError: (e) => {
      if (e instanceof ApiError)
        setErrors(Object.fromEntries(Object.entries(e.fieldErrors).map(([k, v]) => [k, v[0]])));
      toast.error(errorMessage(e));
    },
  });

  const field = (
    id: string,
    label: string,
    value: string,
    set: (v: string) => void,
    ltr = false,
  ) => (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        value={value}
        onChange={(e) => set(e.target.value)}
        dir={ltr ? "ltr" : undefined}
        className={ltr ? "h-11 text-start" : "h-11"}
        aria-invalid={!!errors[id]}
        aria-describedby={errors[id] ? `${id}-error` : undefined}
      />
      {errors[id] && (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {errors[id]}
        </p>
      )}
    </div>
  );

  return (
    <section className="rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-7">
      <h2 className="mb-5 text-lg font-bold">اطلاعات حساب</h2>
      <div className="grid gap-6 sm:grid-cols-[auto_1fr]">
        <ImagePicker
          label="تصویر پروفایل"
          aspect="square"
          file={avatar}
          existingUrl={user.avatar}
          onChange={setAvatar}
        />
        <div className="grid gap-4">
          {field("name", "نام و نام خانوادگی", name, setName)}
          {field("email", "ایمیل", email, setEmail, true)}
          {field("phone", "شماره موبایل", phone, setPhone, true)}
          <p className="text-xs text-muted-foreground">
            با هر کدام از ایمیل یا موبایل می‌توانید وارد شوید؛ حداقل یکی لازم است.
          </p>
        </div>
      </div>
      <div className="mt-5 flex justify-end">
        <Button onClick={() => save.mutate()} disabled={save.isPending}>
          {save.isPending ? <Loader2Icon className="animate-spin" /> : <SaveIcon />} ذخیره
        </Button>
      </div>
    </section>
  );
}

function PasswordForm() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [error, setError] = useState<string | null>(null);
  const change = useMutation({
    // Goes through the BFF so this browser receives the new tokens (others are signed out).
    mutationFn: async () => {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ current_password: current, new_password: next }),
      });
      if (!res.ok) throw await toApiError(res);
    },
    onSuccess: () => {
      setCurrent("");
      setNext("");
      setError(null);
      toast.success("رمز عبور تغییر کرد و از دستگاه‌های دیگر خارج شدید.");
    },
    onError: (e) => {
      const fieldMsg = e instanceof ApiError ? Object.values(e.fieldErrors)[0]?.[0] : undefined;
      setError(fieldMsg ?? errorMessage(e));
    },
  });
  return (
    <section className="rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-7">
      <h2 className="mb-5 text-lg font-bold">تغییر رمز عبور</h2>
      <form
        className="grid max-w-md gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          change.mutate();
        }}
      >
        {error && <FormAlert message={error} />}
        <div className="grid gap-1.5">
          <Label htmlFor="current-password">رمز عبور فعلی</Label>
          <PasswordInput
            id="current-password"
            autoComplete="current-password"
            className="h-11"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="new-password">رمز عبور جدید</Label>
          <PasswordInput
            id="new-password"
            autoComplete="new-password"
            className="h-11"
            value={next}
            onChange={(e) => setNext(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">حداقل ۸ کاراکتر، ترکیبی از حرف و عدد.</p>
        </div>
        <Button
          type="submit"
          className="justify-self-start"
          disabled={change.isPending || !current || next.length < 8}
        >
          {change.isPending && <Loader2Icon className="animate-spin" />} تغییر رمز عبور
        </Button>
      </form>
    </section>
  );
}
