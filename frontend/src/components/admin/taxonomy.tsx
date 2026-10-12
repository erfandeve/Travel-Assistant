"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { EyeOffIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { adminApi } from "@/lib/api/admin";
import { errorMessage } from "@/lib/api/errors";
import { placesApi } from "@/lib/api/places";
import type { Category, Tag } from "@/lib/api/types";
import { toFaDigits } from "@/lib/format";

import { EntityDialog, numeric, type EntityValues, type FieldSpec } from "./entity-dialog";
import { PageHeader } from "./ui";

const KINDS: [string, string][] = [
  ["food", "غذا و نوشیدنی"],
  ["entertainment", "تفریح و سرگرمی"],
  ["nature", "طبیعت و فضای باز"],
  ["culture", "فرهنگی و تاریخی"],
  ["shopping", "خرید"],
  ["lodging", "اقامت"],
];
const TAG_KINDS: [string, string][] = [
  ["cuisine", "نوع غذا"],
  ["feature", "امکانات"],
  ["vibe", "حال‌وهوا"],
  ["product", "محصولات و خدمات"],
];

type Editing<T> = { item: T | null; open: boolean };

export function TaxonomyAdmin() {
  const qc = useQueryClient();
  // Admin sees inactive categories too (the API includes them for admins).
  const categories = useQuery({ queryKey: ["admin", "categories"], queryFn: adminApi.categories });
  const tags = useQuery({ queryKey: ["admin", "tags"], queryFn: placesApi.tags });
  const [cat, setCat] = useState<Editing<Category>>({ item: null, open: false });
  const [tag, setTag] = useState<Editing<Tag>>({ item: null, open: false });

  const refresh = () => {
    for (const key of [["admin", "categories"], ["admin", "tags"], ["categories"], ["tags"]])
      qc.invalidateQueries({ queryKey: key });
  };
  const remove = async (fn: () => Promise<void>, label: string) => {
    if (!window.confirm(`«${label}» حذف شود؟`)) return;
    try {
      await fn();
      toast.success("حذف شد.");
      refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const roots = (categories.data ?? []).filter((c) => !c.parent);
  const childrenOf = (slug: string) => (categories.data ?? []).filter((c) => c.parent === slug);

  const categoryFields: FieldSpec[] = [
    { name: "name", label: "نام", type: "text", required: true },
    {
      name: "slug",
      label: "نامک (انگلیسی)",
      type: "text",
      ltr: true,
      required: true,
      hint: "در آدرس‌ها و هوش مصنوعی استفاده می‌شود؛ بعداً تغییرش ندهید.",
    },
    {
      name: "parent",
      label: "دسته‌ی والد",
      type: "select",
      allowEmpty: "— بدون والد —",
      options: roots.filter((r) => r.slug !== cat.item?.slug).map((r) => [r.slug, r.name]),
    },
    { name: "kind", label: "نوع (برای تقسیم بودجه)", type: "select", options: KINDS },
    { name: "icon", label: "آیکون lucide", type: "text", ltr: true },
    { name: "order", label: "ترتیب", type: "number" },
    { name: "is_active", label: "فعال", type: "switch" },
  ];

  return (
    <div>
      <PageHeader
        title="دسته‌بندی‌ها و تگ‌ها"
        description="ساختار درختی دسته‌ها و تگ‌هایی که صاحبان کسب‌وکار و هوش مصنوعی استفاده می‌کنند"
      />
      <Tabs defaultValue="categories">
        <TabsList>
          <TabsTrigger value="categories" className="px-4">
            دسته‌بندی‌ها
          </TabsTrigger>
          <TabsTrigger value="tags" className="px-4">
            تگ‌ها
          </TabsTrigger>
        </TabsList>

        <TabsContent value="categories" className="mt-4 space-y-4">
          <Button onClick={() => setCat({ item: null, open: true })}>
            <PlusIcon /> دسته‌ی جدید
          </Button>
          {categories.isPending ? (
            <Skeleton className="h-80 rounded-2xl" />
          ) : (
            <ul className="divide-y divide-border rounded-2xl border border-border bg-card shadow-soft">
              {roots.map((root) => (
                <li key={root.slug}>
                  <CategoryRow
                    category={root}
                    onEdit={() => setCat({ item: root, open: true })}
                    onDelete={() => remove(() => adminApi.deleteCategory(root.slug), root.name)}
                  />
                  {childrenOf(root.slug).length > 0 && (
                    <ul className="border-t border-border bg-muted/30 ps-6">
                      {childrenOf(root.slug).map((child) => (
                        <li key={child.slug} className="border-b border-border last:border-0">
                          <CategoryRow
                            category={child}
                            onEdit={() => setCat({ item: child, open: true })}
                            onDelete={() =>
                              remove(() => adminApi.deleteCategory(child.slug), child.name)
                            }
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        <TabsContent value="tags" className="mt-4 space-y-4">
          <Button onClick={() => setTag({ item: null, open: true })}>
            <PlusIcon /> تگ جدید
          </Button>
          {TAG_KINDS.map(([kind, label]) => (
            <section
              key={kind}
              className="rounded-2xl border border-border bg-card p-4 shadow-soft"
            >
              <h2 className="mb-3 font-semibold">{label}</h2>
              <ul className="flex flex-wrap gap-2">
                {(tags.data ?? [])
                  .filter((t) => t.kind === kind)
                  .map((t) => (
                    <li
                      key={t.slug}
                      className="group flex items-center gap-1 rounded-full border border-border bg-background py-1 ps-3 pe-1 text-sm"
                    >
                      {t.name}
                      <span className="ltr text-xs text-muted-foreground">{t.slug}</span>
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label={`ویرایش ${t.name}`}
                        onClick={() => setTag({ item: t, open: true })}
                      >
                        <PencilIcon />
                      </Button>
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label={`حذف ${t.name}`}
                        onClick={() => remove(() => adminApi.deleteTag(t.slug), t.name)}
                      >
                        <Trash2Icon />
                      </Button>
                    </li>
                  ))}
              </ul>
            </section>
          ))}
        </TabsContent>
      </Tabs>

      {cat.open && (
        <EntityDialog
          open
          onOpenChange={(o) => setCat({ item: cat.item, open: o })}
          title={cat.item ? `ویرایش «${cat.item.name}»` : "دسته‌ی جدید"}
          fields={categoryFields}
          initial={{
            name: "",
            slug: "",
            parent: null,
            kind: "food",
            icon: "",
            order: 0,
            is_active: true,
            ...(cat.item as unknown as EntityValues),
          }}
          onSubmit={async (v) => {
            await adminApi.saveCategory(numeric(v, ["order"]) as Partial<Category>, cat.item?.slug);
            toast.success("ذخیره شد.");
            refresh();
          }}
        />
      )}
      {tag.open && (
        <EntityDialog
          open
          onOpenChange={(o) => setTag({ item: tag.item, open: o })}
          title={tag.item ? `ویرایش «${tag.item.name}»` : "تگ جدید"}
          fields={[
            { name: "name", label: "نام", type: "text", required: true },
            { name: "slug", label: "نامک (انگلیسی)", type: "text", ltr: true, required: true },
            { name: "kind", label: "نوع", type: "select", options: TAG_KINDS },
          ]}
          initial={{
            name: "",
            slug: "",
            kind: "cuisine",
            ...(tag.item as unknown as EntityValues),
          }}
          onSubmit={async (v) => {
            await adminApi.saveTag(v as Partial<Tag>, tag.item?.slug);
            toast.success("ذخیره شد.");
            refresh();
          }}
        />
      )}
    </div>
  );
}

function CategoryRow({
  category,
  onEdit,
  onDelete,
}: {
  category: Category;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 font-medium">
          {category.name}
          {!category.is_active && (
            <EyeOffIcon className="size-3.5 text-muted-foreground" aria-label="غیرفعال" />
          )}
        </p>
        <p className="text-xs text-muted-foreground">
          <span className="ltr">{category.slug}</span> ·{" "}
          {KINDS.find((k) => k[0] === category.kind)?.[1]} · ترتیب {toFaDigits(category.order)}
        </p>
      </div>
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={`ویرایش ${category.name}`}
        onClick={onEdit}
      >
        <PencilIcon />
      </Button>
      <Button size="icon-sm" variant="ghost" aria-label={`حذف ${category.name}`} onClick={onDelete}>
        <Trash2Icon />
      </Button>
    </div>
  );
}
