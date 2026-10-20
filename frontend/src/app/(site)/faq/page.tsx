import type { Metadata } from "next";
import Link from "next/link";

import { FaqList } from "@/components/seo/faq-list";
import { StaticPage } from "@/components/seo/static-page";
import { brandFaqs } from "@/config/faqs";
import { siteConfig } from "@/config/site";
import { absoluteUrl } from "@/lib/seo";

const title = `سؤال‌های پرتکرار ${siteConfig.name}`;
const description = `جواب سؤال‌های رایج درباره‌ی ${siteConfig.name} (${siteConfig.nameEn}): رایگان بودن، نحوه‌ی پیشنهاد کافه و رستوران، برنامه‌ریزی سفر و ثبت کسب‌وکار.`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/faq" },
  openGraph: { title, description, type: "website", url: absoluteUrl("/faq") },
};

export default function FaqPage() {
  return (
    <StaticPage
      title={title}
      path="/faq"
      lead="هر سؤالی که اینجا نیست را از دستیار بپرس یا برایمان پیام بفرست."
    >
      <FaqList faqs={brandFaqs} title="سؤال‌ها" />
      <p>
        جواب سؤالت را پیدا نکردی؟ <Link href="/contact">با ما تماس بگیر</Link>.
      </p>
    </StaticPage>
  );
}
