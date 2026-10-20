"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRightIcon,
  Loader2Icon,
  SaveIcon,
  StarIcon,
  Trash2Icon,
  TriangleAlertIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { toast } from "sonner";

import { EmptyState } from "@/components/common/empty-state";
import { MediaImage } from "@/components/places/media-image";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { businessApi, businessKeys, MENU_SECTIONS, type ManagedPlace } from "@/lib/api/business";
import { ApiError, errorMessage } from "@/lib/api/errors";
import { formatToman, toFaDigits } from "@/lib/format";

import { BasicsFields } from "./fields/basics-fields";
import { ContactFields } from "./fields/contact-fields";
import { HoursEditor } from "./fields/hours-editor";
import { ImagePicker } from "./fields/image-picker";
import {
  ActivityForm,
  LimitHeading,
  LimitReached,
  MenuItemForm,
  MenuLinkFields,
} from "./fields/item-forms";
import { LocationFields } from "./fields/location-fields";
import {
  emptyPlaceForm,
  placeFormSchema,
  toPlacePayload,
  validateImageFile,
  ACCEPTED_IMAGES,
  type PlaceFormInput,
  type PlaceFormValues,
} from "./schema";
import { StatusBadge, StatusMessage } from "./status-badge";

function toForm(place: ManagedPlace): PlaceFormInput {
  return {
    ...emptyPlaceForm,
    name: place.name,
    category: place.category,
    tags: place.tags,
    short_description: place.short_description,
    description: place.description,
    price_level: place.price_level,
    avg_cost_per_person: String(place.avg_cost_per_person),
    province: place.province,
    city: place.city,
    address: place.address,
    latitude: place.latitude,
    longitude: place.longitude,
    phone: place.phone,
    website: place.website,
    instagram: place.instagram,
    telegram: place.telegram,
    opening_hours: (place.opening_hours ?? {}) as Record<string, [string, string][]>,
    hours_note: place.hours_note,
    menu_url: place.menu_url ?? "",
  };
}

interface EditorOptions {
  backHref?: string;
  backLabel?: string;
  /** Extra panel rendered under the header (admins: moderation controls). */
  renderExtra?: (place: ManagedPlace) => ReactNode;
}

export function PlaceEditor({ id, ...options }: { id: string } & EditorOptions) {
  const query = useQuery({ queryKey: businessKeys.place(id), queryFn: () => businessApi.get(id) });

  if (query.isPending) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-1/3" />
        <Skeleton className="h-96 w-full rounded-2xl" />
      </div>
    );
  }
  if (query.isError) {
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return (
      <EmptyState
        icon={TriangleAlertIcon}
        title={notFound ? "این کسب‌وکار پیدا نشد" : "بارگذاری انجام نشد"}
        description={
          notFound
            ? "ممکن است حذف شده باشد یا متعلق به حساب دیگری باشد."
            : errorMessage(query.error)
        }
        action={
          <Button asChild>
            <Link href="/business/dashboard">بازگشت به داشبورد</Link>
          </Button>
        }
      />
    );
  }
  return <Editor place={query.data} {...options} />;
}

function Editor({
  place,
  backHref = "/business/dashboard",
  backLabel = "داشبورد",
  renderExtra,
}: { place: ManagedPlace } & EditorOptions) {
  const qc = useQueryClient();
  const form = useForm<PlaceFormInput, unknown, PlaceFormValues>({
    resolver: zodResolver(placeFormSchema),
    defaultValues: toForm(place),
  });

  useEffect(() => {
    form.reset(toForm(place));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place.updated_at]);

  const save = useMutation({
    mutationFn: (values: PlaceFormValues) => businessApi.update(place.id, toPlacePayload(values)),
    onSuccess: (updated) => {
      qc.setQueryData(businessKeys.place(place.id), updated);
      qc.invalidateQueries({ queryKey: businessKeys.places });
      toast.success(
        place.status === "rejected"
          ? "ذخیره شد و دوباره برای بررسی ارسال شد."
          : "تغییرات ذخیره شد.",
      );
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const onSave = form.handleSubmit(
    (values) => save.mutate(values),
    () => toast.error("بعضی فیلدها نادرست است؛ تب‌ها را بررسی کنید."),
  );

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowRightIcon className="size-4" /> {backLabel}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold">{place.name}</h1>
          <StatusBadge status={place.status} />
        </div>
        <StatusMessage
          status={place.status}
          reason={place.status_reason}
          adminNote={place.admin_note}
        />
        {renderExtra?.(place)}
      </div>

      <Tabs defaultValue="basics">
        <TabsList className="h-auto w-full scrollbar-thin justify-start overflow-x-auto">
          {[
            ["basics", "اطلاعات"],
            ["location", "موقعیت"],
            ["contact", "تماس"],
            ["hours", "ساعت کاری"],
            ["photos", "عکس‌ها"],
            ["menu", "منو"],
            ["activities", "فعالیت‌ها"],
          ].map(([value, label]) => (
            <TabsTrigger key={value} value={value} className="flex-none px-4 py-1.5">
              {label}
            </TabsTrigger>
          ))}
        </TabsList>

        <div className="mt-4 rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-7">
          <FormProvider {...form}>
            {(["basics", "location", "contact", "hours"] as const).map((tab) => (
              <TabsContent
                key={tab}
                value={tab}
                forceMount
                className="data-[state=inactive]:hidden"
              >
                {tab === "basics" && <BasicsFields />}
                {tab === "location" && <LocationFields />}
                {tab === "contact" && <ContactFields />}
                {tab === "hours" && <HoursEditor />}
                <div className="mt-6 flex justify-end border-t border-border pt-5">
                  <Button
                    size="lg"
                    onClick={() => void onSave()}
                    disabled={save.isPending || !form.formState.isDirty}
                  >
                    {save.isPending ? <Loader2Icon className="animate-spin" /> : <SaveIcon />}
                    ذخیره‌ی تغییرات
                  </Button>
                </div>
              </TabsContent>
            ))}
          </FormProvider>
          <TabsContent value="photos">
            <PhotosTab place={place} />
          </TabsContent>
          <TabsContent value="menu">
            <MenuTab place={place} />
          </TabsContent>
          <TabsContent value="activities">
            <ActivitiesTab place={place} />
          </TabsContent>
        </div>
      </Tabs>

      <DangerZone place={place} afterDelete={backHref} />
    </div>
  );
}

function PhotosTab({ place }: { place: ManagedPlace }) {
  const qc = useQueryClient();
  const images = useQuery({
    queryKey: businessKeys.images(place.id),
    queryFn: () => businessApi.images(place.id),
  });
  const [busy, setBusy] = useState(false);

  const uploadMedia = async (files: { logo?: File; cover?: File }) => {
    setBusy(true);
    try {
      const updated = await businessApi.uploadMedia(place.id, files);
      qc.setQueryData(businessKeys.place(place.id), updated);
      qc.invalidateQueries({ queryKey: businessKeys.places });
      toast.success("تصویر به‌روز شد.");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const addImages = async (files: File[]) => {
    setBusy(true);
    try {
      for (const file of files) await businessApi.addImage(place.id, file);
      await images.refetch();
      toast.success("عکس‌ها اضافه شد.");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8" aria-busy={busy}>
      <div className="grid gap-6 sm:grid-cols-[auto_1fr]">
        <ImagePicker
          label="لوگو"
          aspect="square"
          file={null}
          existingUrl={place.logo_thumb}
          onChange={(f) => f && void uploadMedia({ logo: f })}
        />
        <ImagePicker
          label="عکس کاور"
          file={null}
          existingUrl={place.cover_thumb ?? place.cover}
          onChange={(f) => f && void uploadMedia({ cover: f })}
        />
      </div>
      <section className="space-y-3">
        <h3 className="font-semibold">گالری</h3>
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
          {images.data?.map((img) => (
            <li
              key={img.id}
              className="relative aspect-square overflow-hidden rounded-xl border border-border"
            >
              <MediaImage src={img.thumb || img.image} alt={img.caption} fill sizes="200px" />
              <Button
                size="icon-sm"
                variant="outline"
                className="absolute end-1.5 top-1.5 bg-background/90"
                aria-label="حذف عکس"
                onClick={async () => {
                  try {
                    await businessApi.removeImage(place.id, img.id);
                    qc.setQueryData(
                      businessKeys.images(place.id),
                      images.data?.filter((i) => i.id !== img.id),
                    );
                  } catch (e) {
                    toast.error(errorMessage(e));
                  }
                }}
              >
                <Trash2Icon />
              </Button>
            </li>
          ))}
          <li>
            <label className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-border text-xs text-muted-foreground hover:border-primary/50">
              {busy ? <Loader2Icon className="size-5 animate-spin" /> : "افزودن عکس"}
              <input
                type="file"
                multiple
                accept={ACCEPTED_IMAGES}
                className="sr-only"
                disabled={busy}
                onChange={(e) => {
                  const files = Array.from(e.target.files ?? []);
                  e.target.value = "";
                  const valid = files.filter((f) => {
                    const err = validateImageFile(f);
                    if (err) toast.error(`${f.name}: ${err}`);
                    return !err;
                  });
                  if (valid.length) void addImages(valid);
                }}
              />
            </label>
          </li>
        </ul>
      </section>
    </div>
  );
}

function MenuTab({ place }: { place: ManagedPlace }) {
  const placeId = place.id;
  const qc = useQueryClient();
  const key = businessKeys.menu(placeId);
  const items = useQuery({ queryKey: key, queryFn: () => businessApi.menuItems(placeId) });
  const refresh = () => qc.invalidateQueries({ queryKey: key });
  const limit = place.item_limits?.menu ?? null;
  const count = items.data?.length ?? 0;

  return (
    <div className="space-y-5">
      <MenuLinkSection place={place} />
      {limit != null && <LimitHeading title="آیتم‌های شاخص منو" count={count} limit={limit} />}
      {items.data?.length ? (
        <ul className="divide-y divide-border rounded-2xl border border-border">
          {items.data.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center gap-3 p-3">
              {item.image_thumb ? (
                <MediaImage
                  src={item.image_thumb}
                  alt=""
                  width={44}
                  height={44}
                  className="size-11 rounded-lg"
                />
              ) : (
                <span className="size-11 rounded-lg bg-muted" aria-hidden />
              )}
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 font-medium">
                  {item.name}
                  {item.is_signature && (
                    <StarIcon
                      className="size-3.5 fill-saffron text-saffron"
                      aria-label="غذای شاخص"
                    />
                  )}
                </p>
                <p className="text-xs text-muted-foreground">
                  {MENU_SECTIONS.find((s) => s.value === item.section)?.label} ·{" "}
                  {formatToman(item.price)}
                </p>
              </div>
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <Switch
                  checked={item.is_available}
                  onCheckedChange={async (checked) => {
                    await businessApi
                      .updateMenuItem(placeId, item.id, { is_available: checked })
                      .catch((e) => toast.error(errorMessage(e)));
                    refresh();
                  }}
                  aria-label={`موجود بودن ${item.name}`}
                />
                موجود
              </label>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={`حذف ${item.name}`}
                onClick={async () => {
                  await businessApi
                    .removeMenuItem(placeId, item.id)
                    .catch((e) => toast.error(errorMessage(e)));
                  refresh();
                }}
              >
                <Trash2Icon />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          {items.isPending ? "در حال بارگذاری…" : "هنوز آیتمی در منو ثبت نشده است."}
        </p>
      )}
      {limit != null && count >= limit ? (
        <LimitReached limit={limit} what="آیتم منو" />
      ) : (
        <MenuItemForm
          onSubmit={async (v) => {
            try {
              await businessApi.addMenuItem(placeId, { ...v, image: v.image });
              toast.success(`«${v.name}» به منو اضافه شد.`);
              refresh();
            } catch (e) {
              toast.error(errorMessage(e));
              throw e;
            }
          }}
        />
      )}
    </div>
  );
}

function MenuLinkSection({ place }: { place: ManagedPlace }) {
  const qc = useQueryClient();
  const [url, setUrl] = useState(place.menu_url ?? "");
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  const apply = async (run: () => Promise<ManagedPlace>, message: string) => {
    setBusy(true);
    try {
      const updated = await run();
      qc.setQueryData(businessKeys.place(place.id), updated);
      toast.success(message);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const saveUrl = () => {
    const value = url.trim();
    if (value && !/^https?:\/\/\S+\.\S+/.test(value)) {
      setError("یک آدرس معتبر وارد کنید (با https:// شروع شود).");
      return;
    }
    setError(undefined);
    void apply(() => businessApi.update(place.id, { menu_url: value }), "لینک منو ذخیره شد.");
  };

  return (
    <MenuLinkFields
      urlField={{
        name: "menu_url",
        value: url,
        onChange: (e) => setUrl(e.target.value),
      }}
      urlError={error}
      qrPicker={
        <ImagePicker
          label="QR کد منو"
          aspect="square"
          file={null}
          existingUrl={place.menu_qr}
          onChange={(f) =>
            f &&
            void apply(() => businessApi.uploadMedia(place.id, { menu_qr: f }), "QR منو به‌روز شد.")
          }
          hint="تصویر QR منوی آنلاین"
        />
      }
      footer={
        <Button
          type="button"
          variant="outline"
          onClick={saveUrl}
          disabled={busy || url.trim() === (place.menu_url ?? "")}
        >
          {busy ? <Loader2Icon className="animate-spin" /> : <SaveIcon />}
          ذخیره‌ی لینک منو
        </Button>
      }
    />
  );
}

function ActivitiesTab({ place }: { place: ManagedPlace }) {
  const placeId = place.id;
  const qc = useQueryClient();
  const key = businessKeys.activities(placeId);
  const items = useQuery({ queryKey: key, queryFn: () => businessApi.activities(placeId) });
  const refresh = () => qc.invalidateQueries({ queryKey: key });
  const limit = place.item_limits?.activities ?? null;
  const count = items.data?.length ?? 0;

  return (
    <div className="space-y-5">
      {limit != null && <LimitHeading title="محصولات شاخص" count={count} limit={limit} />}
      {items.data?.length ? (
        <ul className="divide-y divide-border rounded-2xl border border-border">
          {items.data.map((a) => (
            <li key={a.id} className="flex items-center gap-3 p-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{a.name}</p>
                <p className="text-xs text-muted-foreground">
                  {a.price ? formatToman(a.price) : "رایگان"}
                  {a.price_unit && a.price ? ` · ${a.price_unit}` : ""}
                  {a.duration_minutes ? ` · ${toFaDigits(a.duration_minutes)} دقیقه` : ""}
                </p>
              </div>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={`حذف ${a.name}`}
                onClick={async () => {
                  await businessApi
                    .removeActivity(placeId, a.id)
                    .catch((e) => toast.error(errorMessage(e)));
                  refresh();
                }}
              >
                <Trash2Icon />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          {items.isPending ? "در حال بارگذاری…" : "هنوز فعالیتی ثبت نشده است."}
        </p>
      )}
      {limit != null && count >= limit ? (
        <LimitReached limit={limit} what="محصول" />
      ) : (
        <ActivityForm
          onSubmit={async (v) => {
            try {
              await businessApi.addActivity(placeId, v);
              toast.success(`«${v.name}» اضافه شد.`);
              refresh();
            } catch (e) {
              toast.error(errorMessage(e));
              throw e;
            }
          }}
        />
      )}
    </div>
  );
}

function DangerZone({ place, afterDelete }: { place: ManagedPlace; afterDelete: string }) {
  const router = useRouter();
  const qc = useQueryClient();
  const remove = useMutation({
    mutationFn: () => businessApi.remove(place.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: businessKeys.places });
      toast.success("کسب‌وکار حذف شد.");
      router.push(afterDelete);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-destructive/30 p-4">
      <div>
        <h2 className="font-semibold">حذف کسب‌وکار</h2>
        <p className="text-sm text-muted-foreground">
          همه‌ی اطلاعات، عکس‌ها، منو و نظرها برای همیشه حذف می‌شود.
        </p>
      </div>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="destructive">حذف</Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>«{place.name}» حذف شود؟</AlertDialogTitle>
            <AlertDialogDescription>این کار قابل بازگشت نیست.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>انصراف</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => remove.mutate()}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              حذف برای همیشه
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
