import { ChevronLeftIcon } from "lucide-react";
import Link from "next/link";

import { breadcrumbLd, JsonLd } from "@/lib/seo";

/** Visible breadcrumb trail + matching BreadcrumbList JSON-LD. The last item is the current page. */
export function Breadcrumbs({ items }: { items: { name: string; path: string }[] }) {
  const trail = [{ name: "خانه", path: "/" }, ...items];
  return (
    <>
      <JsonLd data={breadcrumbLd(trail)} />
      <nav aria-label="مسیر صفحه" className="mb-5 text-sm text-muted-foreground">
        <ol className="flex flex-wrap items-center gap-1">
          {trail.map((item, i) => {
            const last = i === trail.length - 1;
            return (
              <li key={item.path} className="flex items-center gap-1">
                {last ? (
                  <span aria-current="page" className="font-medium text-foreground">
                    {item.name}
                  </span>
                ) : (
                  <Link href={item.path} className="hover:text-foreground">
                    {item.name}
                  </Link>
                )}
                {!last && <ChevronLeftIcon className="size-3.5" aria-hidden />}
              </li>
            );
          })}
        </ol>
      </nav>
    </>
  );
}
