import { AtSignIcon, MailIcon, SendIcon, StoreIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { ContactForm } from "@/components/contact/contact-form";
import { StaticPage } from "@/components/seo/static-page";
import { siteConfig } from "@/config/site";
import { absoluteUrl, JsonLd } from "@/lib/seo";

const title = "تماس با ما";
const description = `راه‌های ارتباط با ${siteConfig.name} (${siteConfig.nameEn}): پیشنهاد، انتقاد، همکاری، ثبت کسب‌وکار و گزارش اطلاعات نادرست.`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/contact" },
  openGraph: { title: `${title} | ${siteConfig.name}`, description, url: absoluteUrl("/contact") },
};

export default function ContactPage() {
  const { email, instagram, telegram } = siteConfig.contact;
  const channels = [
    email && { icon: MailIcon, label: "ایمیل", value: email, href: `mailto:${email}` },
    instagram && {
      icon: AtSignIcon,
      label: "اینستاگرام",
      value: `@${instagram}`,
      href: `https://instagram.com/${instagram}`,
    },
    telegram && {
      icon: SendIcon,
      label: "تلگرام",
      value: `@${telegram}`,
      href: `https://t.me/${telegram}`,
    },
  ].filter(Boolean) as { icon: typeof MailIcon; label: string; value: string; href: string }[];

  return (
    <StaticPage
      title={title}
      path="/contact"
      lead={`سؤال، پیشنهاد یا درخواست همکاری داری؟ پیامت مستقیم به تیم ${siteConfig.name} می‌رسد.`}
    >
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ContactPage",
          name: title,
          url: absoluteUrl("/contact"),
          about: { "@id": `${absoluteUrl("/")}#organization` },
        }}
      />
      <ContactForm />
      {channels.length > 0 && (
        <ul className="!ms-0 grid !list-none gap-3 sm:grid-cols-3">
          {channels.map((c) => (
            <li key={c.label} className="!ms-0">
              <a
                href={c.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 !no-underline"
              >
                <c.icon className="size-5 text-primary" aria-hidden />
                <span>
                  <span className="block text-xs text-muted-foreground">{c.label}</span>
                  <span className="text-foreground" dir="ltr">
                    {c.value}
                  </span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
      <p className="flex items-start gap-2 rounded-2xl bg-muted p-4 text-sm">
        <StoreIcon className="mt-1 size-4 shrink-0 text-primary" aria-hidden />
        <span>
          صاحب کسب‌وکاری؟ برای معرفی رایگان مکانت مستقیم از{" "}
          <Link href="/business/register">ثبت کسب‌وکار</Link> شروع کن.
        </span>
      </p>
    </StaticPage>
  );
}
