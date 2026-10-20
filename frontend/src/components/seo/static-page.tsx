import type { ReactNode } from "react";

import { Breadcrumbs } from "./breadcrumbs";

/** Shell for text pages (about, terms, privacy…): breadcrumb, title, readable prose column. */
export function StaticPage({
  title,
  path,
  lead,
  updated,
  children,
}: {
  title: string;
  path: string;
  lead?: ReactNode;
  updated?: string;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <Breadcrumbs items={[{ name: title, path }]} />
      <header className="mb-8 space-y-3">
        <h1 className="text-3xl font-extrabold sm:text-4xl">{title}</h1>
        {lead && <p className="text-lg leading-9 text-muted-foreground">{lead}</p>}
        {updated && <p className="text-xs text-muted-foreground">آخرین به‌روزرسانی: {updated}</p>}
      </header>
      <div className="space-y-5 leading-8 text-foreground/90 [&_a]:font-medium [&_a]:text-primary [&_a]:underline-offset-4 hover:[&_a]:underline [&_h2]:pt-4 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-foreground [&_li]:ms-5 [&_ul]:list-disc [&_ul]:space-y-2">
        {children}
      </div>
    </div>
  );
}
