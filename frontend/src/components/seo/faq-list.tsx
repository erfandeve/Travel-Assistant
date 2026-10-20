import { ChevronDownIcon } from "lucide-react";

import { faqLd, JsonLd } from "@/lib/seo";

/** Accessible FAQ (native <details>) with FAQPage JSON-LD built from the same content. */
export function FaqList({
  faqs,
  title = "سؤال‌های پرتکرار",
  id = "faq",
}: {
  faqs: { q: string; a: string }[];
  title?: string;
  id?: string;
}) {
  if (!faqs.length) return null;
  return (
    <section aria-labelledby={`${id}-title`} className="space-y-4">
      <JsonLd data={faqLd(faqs)} />
      <h2 id={`${id}-title`} className="text-xl font-bold">
        {title}
      </h2>
      <div className="divide-y divide-border rounded-2xl border border-border bg-card">
        {faqs.map((f) => (
          <details key={f.q} className="group p-4 [&_summary::-webkit-details-marker]:hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-semibold">
              <h3 className="text-base">{f.q}</h3>
              <ChevronDownIcon
                className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                aria-hidden
              />
            </summary>
            <p className="mt-3 text-sm leading-8 text-muted-foreground">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
