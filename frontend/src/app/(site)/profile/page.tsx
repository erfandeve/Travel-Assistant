import type { Metadata } from "next";

import { ProfileSettings } from "@/components/account/profile";

export const metadata: Metadata = { title: "تنظیمات پروفایل", robots: { index: false } };

export default function ProfilePage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
      <ProfileSettings />
    </div>
  );
}
