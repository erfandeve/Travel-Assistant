import type { Metadata } from "next";

import { BusinessWizard } from "@/components/business/wizard";

export const metadata: Metadata = {
  title: "ثبت کسب‌وکار",
  description: "کسب‌وکار خود را ثبت کنید تا دستیار هوشمند آن را به مسافران و مشتریان پیشنهاد دهد.",
};

export default function BusinessRegisterPage() {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6">
      <header className="mb-8 space-y-2">
        <h1 className="text-3xl font-extrabold">کسب‌وکارتان را ثبت کنید</h1>
        <p className="leading-8 text-muted-foreground">
          رایگان است. بعد از بررسی تیم ما، دستیار هوشمند کسب‌وکار شما را به افرادی که دنبال جایی مثل
          شما هستند پیشنهاد می‌دهد.
        </p>
      </header>
      <BusinessWizard />
    </div>
  );
}
