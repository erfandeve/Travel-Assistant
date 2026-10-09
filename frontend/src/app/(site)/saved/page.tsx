import type { Metadata } from "next";

import { SavedItems } from "@/components/account/saved";

export const metadata: Metadata = { title: "ذخیره‌شده‌ها", robots: { index: false } };

export default function SavedPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <SavedItems />
    </div>
  );
}
