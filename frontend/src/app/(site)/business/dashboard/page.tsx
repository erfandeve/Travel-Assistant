import type { Metadata } from "next";

import { BusinessDashboard } from "@/components/business/dashboard";

export const metadata: Metadata = { title: "داشبورد کسب‌وکار", robots: { index: false } };

export default function BusinessDashboardPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <BusinessDashboard />
    </div>
  );
}
