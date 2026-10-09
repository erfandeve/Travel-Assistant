import type { Metadata } from "next";
import { Suspense } from "react";

import { LoginForm } from "@/components/auth/login-form";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = { title: "ورود" };

export default function LoginPage() {
  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold">خوش برگشتی 👋</h1>
        <p className="text-muted-foreground">با ایمیل، شماره موبایل یا نام کاربری وارد شو.</p>
      </header>
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-xl" />}>
        <LoginForm />
      </Suspense>
    </div>
  );
}
