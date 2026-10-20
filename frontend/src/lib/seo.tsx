import { siteConfig } from "@/config/site";

export const siteBase = siteConfig.url.replace(/\/$/, "");

export function absoluteUrl(path: string) {
  return `${siteBase}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Renders schema.org JSON-LD safely (no `</script>` breakout). */
export function JsonLd({ data }: { data: object }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}

export function breadcrumbLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

export function faqLd(faqs: { q: string; a: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
}

/** URL of a «کافه در تهران» landing page. */
export function landingPath(city: string, category: string) {
  return `/city/${city}/${category}`;
}
