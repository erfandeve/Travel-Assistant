import type { Metadata } from "next";
import Link from "next/link";

import { StaticPage } from "@/components/seo/static-page";
import { siteConfig } from "@/config/site";
import { absoluteUrl, JsonLd } from "@/lib/seo";

const title = `درباره‌ی ${siteConfig.name}`;
const description = `${siteConfig.name} (${siteConfig.nameEn}) چیست؟ دستیار هوشمندی که بهترین کافه، رستوران، اتاق فرار، هتل و جاهای دیدنی هر شهر را با قیمت و امتیاز واقعی پیدا می‌کند و برنامه‌ی سفر می‌چیند.`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/about" },
  openGraph: { title, description, type: "website", url: absoluteUrl("/about") },
};

export default function AboutPage() {
  return (
    <StaticPage
      title={title}
      path="/about"
      lead={`${siteConfig.name} (${siteConfig.nameEn}) یعنی «جای بعدی‌ات را پیدا کن». ما کمک می‌کنیم بدون گشتن بین ده‌ها صفحه و پیج، جای درست را برای غذا، تفریح، خرید و سفر پیدا کنی.`}
    >
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "AboutPage",
          name: title,
          url: absoluteUrl("/about"),
          inLanguage: "fa-IR",
          about: { "@id": `${absoluteUrl("/")}#organization` },
        }}
      />
      <h2>{siteConfig.name} چه کاری انجام می‌دهد؟</h2>
      <p>
        {siteConfig.name} یک دستیار هوشمند فارسی است. کافی است بگویی کجا هستی، چه حال‌وهوایی
        می‌خواهی و چقدر بودجه داری؛ {siteConfig.name} از بین مکان‌های واقعی و بررسی‌شده، بهترین
        گزینه‌ها را با قیمت، منو، ساعت کاری و امتیاز نشانت می‌دهد. اگر سفر در پیش داری، برنامه‌ی
        روزبه‌روز سفر را هم با بودجه‌ی خودت می‌چیند.
      </p>
      <ul>
        <li>پیدا کردن کافه، رستوران، فست‌فود و سفره‌خانه با منو و قیمت</li>
        <li>اتاق فرار، گیم‌نت، شهربازی، سینما و مراکز تفریحی با قیمت بلیت</li>
        <li>هتل، بوم‌گردی و اقامتگاه برای سفر</li>
        <li>پارک، آبشار، موزه و جاهای دیدنی هر شهر</li>
        <li>فروشگاه‌ها و مراکز خرید با محصولات شاخص</li>
      </ul>

      <h2>چرا به پیشنهادهای {siteConfig.name} می‌شود اعتماد کرد؟</h2>
      <p>
        {siteConfig.name} فقط مکان‌هایی را پیشنهاد می‌دهد که در سایت ثبت و به‌دست تیم ما تأیید
        شده‌اند؛ هوش مصنوعی اجازه ندارد مکان یا قیمت خیالی بسازد. رتبه‌بندی ترکیبی از امتیاز کاربران
        و بررسی تیم است و مکان‌های نمونه به‌وضوح علامت‌گذاری می‌شوند.
      </p>

      <h2>برای صاحبان کسب‌وکار</h2>
      <p>
        اگر کافه، رستوران، مرکز تفریحی، فروشگاه یا اقامتگاه داری، می‌توانی{" "}
        <Link href="/business/register">کسب‌وکارت را رایگان ثبت کنی</Link> تا وقتی کسی دنبال جایی
        مثل تو می‌گردد، {siteConfig.name} تو را پیشنهاد بدهد.
      </p>

      <h2>با ما در ارتباط باش</h2>
      <p>
        پیشنهاد، انتقاد یا درخواست همکاری داری؟ از صفحه‌ی <Link href="/contact">تماس با ما</Link>{" "}
        پیام بده. جواب سؤال‌های رایج هم در <Link href="/faq">سؤال‌های پرتکرار</Link> آمده است.
      </p>
    </StaticPage>
  );
}
