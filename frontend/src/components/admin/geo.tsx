"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PencilIcon, PlusIcon, StarIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { adminApi } from "@/lib/api/admin";
import { errorMessage } from "@/lib/api/errors";
import { placesApi } from "@/lib/api/places";
import type { City, Province } from "@/lib/api/types";
import { toFaDigits } from "@/lib/format";
import { cn } from "@/lib/utils";

import { EntityDialog, numeric, type EntityValues } from "./entity-dialog";
import { PageHeader, TableShell, td, th } from "./ui";

export function GeoAdmin() {
  const qc = useQueryClient();
  const provinces = useQuery({ queryKey: ["provinces"], queryFn: placesApi.provinces });
  const [selected, setSelected] = useState<string | null>(null);
  const province = selected ?? provinces.data?.[0]?.slug ?? null;
  const cities = useQuery({
    queryKey: ["cities", province],
    queryFn: () => placesApi.cities({ province: province! }),
    enabled: !!province,
  });
  const [editProvince, setEditProvince] = useState<{ item: Province | null } | null>(null);
  const [editCity, setEditCity] = useState<{ item: City | null } | null>(null);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["provinces"] });
    qc.invalidateQueries({ queryKey: ["cities"] });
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

  return (
    <div>
      <PageHeader
        title="استان‌ها و شهرها"
        description="شهرهایی که کسب‌وکارها می‌توانند انتخاب کنند؛ مختصات شهر مرکز پیش‌فرض نقشه است."
      />
      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <section className="rounded-2xl border border-border bg-card shadow-soft">
          <div className="flex items-center justify-between border-b border-border p-3">
            <h2 className="font-semibold">استان‌ها ({toFaDigits(provinces.data?.length ?? 0)})</h2>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="استان جدید"
              onClick={() => setEditProvince({ item: null })}
            >
              <PlusIcon />
            </Button>
          </div>
          {provinces.isPending ? (
            <Skeleton className="m-3 h-64" />
          ) : (
            <ul className="max-h-[60vh] overflow-y-auto p-1.5">
              {provinces.data?.map((p) => (
                <li key={p.slug}>
                  <button
                    type="button"
                    onClick={() => setSelected(p.slug)}
                    aria-current={p.slug === province ? "true" : undefined}
                    className={cn(
                      "flex w-full items-center justify-between rounded-lg px-3 py-2 text-start text-sm",
                      p.slug === province ? "bg-secondary font-semibold" : "hover:bg-muted",
                    )}
                  >
                    {p.name}
                    <span className="ltr text-xs text-muted-foreground">{p.slug}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold">
              شهرهای {provinces.data?.find((p) => p.slug === province)?.name}
            </h2>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                const p = provinces.data?.find((x) => x.slug === province);
                if (p) setEditProvince({ item: p });
              }}
            >
              <PencilIcon /> ویرایش استان
            </Button>
            <Button
              size="sm"
              className="ms-auto"
              onClick={() => setEditCity({ item: null })}
              disabled={!province}
            >
              <PlusIcon /> شهر جدید
            </Button>
          </div>
          <TableShell label="شهرها">
            <thead className="border-b border-border bg-muted/40">
              <tr>
                <th className={th}>شهر</th>
                <th className={th}>نامک</th>
                <th className={th}>مختصات</th>
                <th className={th}>
                  <span className="sr-only">عملیات</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {cities.data?.map((c) => (
                <tr key={c.slug}>
                  <td className={td}>
                    <span className="flex items-center gap-1.5 font-medium">
                      {c.name}
                      {c.is_capital && (
                        <StarIcon
                          className="size-3.5 fill-saffron text-saffron"
                          aria-label="مرکز استان"
                        />
                      )}
                    </span>
                  </td>
                  <td className={`${td} ltr text-muted-foreground`}>{c.slug}</td>
                  <td className={`${td} ltr text-xs text-muted-foreground`}>
                    {c.latitude != null ? toFaDigits(`${c.latitude}, ${c.longitude}`) : "—"}
                  </td>
                  <td className={`${td} text-end`}>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`ویرایش ${c.name}`}
                      onClick={() => setEditCity({ item: c })}
                    >
                      <PencilIcon />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`حذف ${c.name}`}
                      onClick={() => remove(() => adminApi.deleteCity(c.slug), c.name)}
                    >
                      <Trash2Icon />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </TableShell>
          <p className="text-xs text-muted-foreground">
            شهر یا استانی که مکان دارد قابل حذف نیست؛ ابتدا مکان‌ها را منتقل کنید.
          </p>
        </section>
      </div>

      {editProvince && (
        <EntityDialog
          open
          onOpenChange={(o) => !o && setEditProvince(null)}
          title={editProvince.item ? `ویرایش «${editProvince.item.name}»` : "استان جدید"}
          fields={[
            { name: "name", label: "نام", type: "text", required: true },
            { name: "slug", label: "نامک (انگلیسی)", type: "text", ltr: true, required: true },
            { name: "order", label: "ترتیب", type: "number" },
          ]}
          initial={{
            name: "",
            slug: "",
            order: 0,
            ...(editProvince.item as unknown as EntityValues),
          }}
          onSubmit={async (v) => {
            await adminApi.saveProvince(
              numeric(v, ["order"]) as Partial<Province>,
              editProvince.item?.slug,
            );
            toast.success("ذخیره شد.");
            refresh();
          }}
        />
      )}
      {editCity && province && (
        <EntityDialog
          open
          onOpenChange={(o) => !o && setEditCity(null)}
          title={editCity.item ? `ویرایش «${editCity.item.name}»` : "شهر جدید"}
          fields={[
            { name: "name", label: "نام", type: "text", required: true },
            { name: "slug", label: "نامک (انگلیسی)", type: "text", ltr: true, required: true },
            { name: "latitude", label: "عرض جغرافیایی", type: "number" },
            { name: "longitude", label: "طول جغرافیایی", type: "number" },
            { name: "is_capital", label: "مرکز استان", type: "switch" },
          ]}
          initial={{
            name: "",
            slug: "",
            latitude: null,
            longitude: null,
            is_capital: false,
            ...(editCity.item as unknown as EntityValues),
            province,
          }}
          onSubmit={async (v) => {
            const body = numeric(v, ["latitude", "longitude"]);
            delete body.province_name;
            delete body.place_count;
            await adminApi.saveCity({ ...body, province } as Partial<City>, editCity.item?.slug);
            toast.success("ذخیره شد.");
            refresh();
          }}
        />
      )}
    </div>
  );
}
