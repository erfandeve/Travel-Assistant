"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckCircle2Icon,
  CheckIcon,
  Loader2Icon,
  SendIcon,
  StarIcon,
  Trash2Icon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { FormProvider, useForm, useFormContext, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { roleLabels } from "@/config/site";
import { useHydrated } from "@/hooks/use-hydrated";
import { useBecomeBusiness, useRegister, useSession } from "@/hooks/use-session";
import { businessApi, MENU_SECTIONS } from "@/lib/api/business";
import { errorMessage } from "@/lib/api/errors";
import { formatToman, toFaDigits } from "@/lib/format";
import { cn } from "@/lib/utils";
import { identifierSchema, passwordSchema } from "@/lib/validation";

import { BasicsFields, useTaxonomy } from "./fields/basics-fields";
import { ContactFields } from "./fields/contact-fields";
import { HoursEditor } from "./fields/hours-editor";
import { GalleryPicker, ImagePicker } from "./fields/image-picker";
import {
  ActivityForm,
  LimitHeading,
  LimitReached,
  MenuItemForm,
  MenuLinkFields,
} from "./fields/item-forms";
import { LocationFields } from "./fields/location-fields";
import {
  DAYS,
  emptyPlaceForm,
  placeFormSchema,
  itemLimitsForKind,
  STEP_FIELDS,
  toPlacePayload,
  type ActivityDraft,
  type MenuDraft,
  type PlaceFormInput,
  type PlaceFormValues,
} from "./schema";

const STEPS = [
  { key: "account", title: "حساب کاربری" },
  { key: "basics", title: "اطلاعات کسب‌وکار" },
  { key: "location", title: "موقعیت" },
  { key: "contact", title: "راه‌های ارتباطی" },
  { key: "hours", title: "ساعت کاری" },
  { key: "photos", title: "عکس‌ها" },
  { key: "items", title: "منو و فعالیت‌ها" },
  { key: "review", title: "بازبینی و ارسال" },
] as const;

const DRAFT_KEY = "business-wizard-draft-v1";

interface Draft {
  step: number;
  values: PlaceFormInput;
  menu: Omit<MenuDraft, "image">[];
  activities: Omit<ActivityDraft, "image">[];
}

function loadDraft(): Draft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? (JSON.parse(raw) as Draft) : null;
  } catch {
    return null;
  }
}

let keyCounter = 0;
const newKey = () => `item-${Date.now()}-${++keyCounter}`;

/** The wizard reads its draft from localStorage, so it only renders on the client. */
export function BusinessWizard() {
  const hydrated = useHydrated();
  if (!hydrated) return <Skeleton className="h-[32rem] w-full rounded-3xl" />;
  return <WizardInner />;
}

function WizardInner() {
  const router = useRouter();
  const { user, isLoading: sessionLoading } = useSession();
  const [initialDraft] = useState(loadDraft);
  const [step, setStep] = useState(() => Math.min(initialDraft?.step ?? 0, STEPS.length - 1));
  const [logo, setLogo] = useState<File | null>(null);
  const [cover, setCover] = useState<File | null>(null);
  const [gallery, setGallery] = useState<File[]>([]);
  const [menuQr, setMenuQr] = useState<File | null>(null);
  const [menu, setMenu] = useState<MenuDraft[]>(
    () => initialDraft?.menu.map((m) => ({ ...m, image: null })) ?? [],
  );
  const [activities, setActivities] = useState<ActivityDraft[]>(
    () => initialDraft?.activities.map((a) => ({ ...a, image: null })) ?? [],
  );
  const [submitState, setSubmitState] = useState<{
    label: string;
    done: number;
    total: number;
  } | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const form = useForm<PlaceFormInput, unknown, PlaceFormValues>({
    resolver: zodResolver(placeFormSchema),
    defaultValues: { ...emptyPlaceForm, ...initialDraft?.values },
    mode: "onTouched",
  });

  useEffect(() => {
    if (initialDraft) toast.info("پیش‌نویس قبلی شما بازیابی شد.");
  }, [initialDraft]);

  // Persist the draft as the user types.
  const values = useWatch({ control: form.control });
  useEffect(() => {
    if (createdId) return;
    const handle = setTimeout(() => {
      try {
        const draft: Draft = {
          step,
          values: values as PlaceFormInput,
          menu: menu.map(({ image: _i, ...rest }) => (void _i, rest)),
          activities: activities.map(({ image: _i, ...rest }) => (void _i, rest)),
        };
        localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
      } catch {
        /* storage full/blocked: the draft just isn't saved */
      }
    }, 400);
    return () => clearTimeout(handle);
  }, [values, menu, activities, step, createdId]);

  const isBusiness = user?.role === "business_owner" || user?.role === "admin";

  const goTo = (next: number) => {
    setStep(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
    requestAnimationFrame(() => headingRef.current?.focus());
  };

  const next = async () => {
    const key = STEPS[step].key;
    if (key === "account" && !isBusiness) return;
    if (key in STEP_FIELDS) {
      const ok = await form.trigger([...STEP_FIELDS[key as keyof typeof STEP_FIELDS]], {
        shouldFocus: true,
      });
      if (!ok) return;
    }
    goTo(Math.min(step + 1, STEPS.length - 1));
  };

  const onValid = async (data: PlaceFormValues) => {
    setSubmitError(null);
    const total = 1 + (logo || cover ? 1 : 0) + gallery.length + menu.length + activities.length;
    let done = 0;
    const progress = (label: string) => setSubmitState({ label, done: done++, total });
    let placeId = createdId;
    try {
      if (!placeId) {
        progress("ثبت اطلاعات کسب‌وکار…");
        const place = await businessApi.create(toPlacePayload(data));
        placeId = place.id;
        setCreatedId(place.id);
      }
      if (logo || cover || menuQr) {
        progress("بارگذاری لوگو، کاور و QR منو…");
        await businessApi.uploadMedia(placeId, {
          logo: logo ?? undefined,
          cover: cover ?? undefined,
          menu_qr: menuQr ?? undefined,
        });
      }
      for (const [i, file] of gallery.entries()) {
        progress(`بارگذاری عکس ${toFaDigits(i + 1)} از ${toFaDigits(gallery.length)}…`);
        await businessApi.addImage(placeId, file);
      }
      for (const item of menu) {
        progress(`ثبت منو: ${item.name}`);
        await businessApi.addMenuItem(placeId, {
          name: item.name,
          description: item.description,
          price: item.price,
          section: item.section,
          is_signature: item.is_signature,
          image: item.image,
        });
      }
      for (const item of activities) {
        progress(`ثبت فعالیت: ${item.name}`);
        await businessApi.addActivity(placeId, {
          name: item.name,
          description: item.description,
          price: item.price,
          price_unit: item.price_unit,
          duration_minutes: item.duration_minutes,
          min_age: item.min_age,
          image: item.image,
        });
      }
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        /* ignore */
      }
      setSubmitState(null);
      goTo(STEPS.length); // success screen
    } catch (error) {
      setSubmitState(null);
      setSubmitError(
        placeId
          ? `کسب‌وکار ثبت شد، اما بخشی از اطلاعات ارسال نشد: ${errorMessage(error)} می‌توانید از داشبورد آن را کامل کنید.`
          : errorMessage(error),
      );
    }
  };

  const submit = () =>
    form.handleSubmit(onValid, () =>
      setSubmitError("بعضی از اطلاعات ناقص یا نادرست است. لطفاً مراحل قبلی را بررسی کنید."),
    )();

  if (step === STEPS.length) {
    return <SuccessScreen onDashboard={() => router.push("/business/dashboard")} />;
  }

  const current = STEPS[step];

  return (
    <div className="space-y-8">
      <Stepper step={step} onJump={(i) => i < step && goTo(i)} />

      <section
        className="rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-8"
        aria-labelledby="wizard-step-title"
      >
        <header className="mb-6 space-y-1">
          <p className="text-sm text-muted-foreground">
            مرحله‌ی {toFaDigits(step + 1)} از {toFaDigits(STEPS.length)}
          </p>
          <h2
            id="wizard-step-title"
            ref={headingRef}
            tabIndex={-1}
            className="text-xl font-bold outline-none"
          >
            {current.title}
          </h2>
        </header>

        <FormProvider {...form}>
          {current.key === "account" &&
            (sessionLoading ? (
              <Skeleton className="h-40 w-full rounded-2xl" />
            ) : (
              <AccountStep onDone={() => goTo(1)} />
            ))}
          {current.key === "basics" && <BasicsFields />}
          {current.key === "location" && <LocationFields />}
          {current.key === "contact" && <ContactFields />}
          {current.key === "hours" && <HoursEditor />}
          {current.key === "photos" && (
            <div className="grid gap-6">
              <div className="grid gap-6 sm:grid-cols-[auto_1fr]">
                <ImagePicker
                  label="لوگو"
                  aspect="square"
                  file={logo}
                  onChange={setLogo}
                  hint="مربعی، حداقل ۴۰۰ پیکسل"
                />
                <ImagePicker
                  label="عکس کاور"
                  file={cover}
                  onChange={setCover}
                  hint="عکس اصلی کارت شما؛ افقی و باکیفیت"
                />
              </div>
              <div className="space-y-2">
                <span className="text-sm font-medium">گالری</span>
                <GalleryPicker files={gallery} onChange={setGallery} />
              </div>
              {logo === null && cover === null && gallery.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  عکس‌ها در پیش‌نویس ذخیره نمی‌شوند؛ اگر صفحه را ببندید باید دوباره انتخابشان کنید.
                </p>
              )}
            </div>
          )}
          {current.key === "items" && (
            <ItemsStep
              menuQr={menuQr}
              setMenuQr={setMenuQr}
              menu={menu}
              setMenu={setMenu}
              activities={activities}
              setActivities={setActivities}
            />
          )}
          {current.key === "review" && (
            <ReviewStep
              logo={logo}
              cover={cover}
              galleryCount={gallery.length}
              menuQr={menuQr}
              menu={menu}
              activities={activities}
              onEdit={goTo}
            />
          )}
        </FormProvider>

        {submitError && <FormAlert message={submitError} />}
        {submitState && (
          <div className="mt-6 space-y-2" role="status" aria-live="polite">
            <p className="flex items-center gap-2 text-sm">
              <Loader2Icon className="size-4 animate-spin" /> {submitState.label}
            </p>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${Math.round((submitState.done / submitState.total) * 100)}%` }}
              />
            </div>
          </div>
        )}

        <footer className="mt-8 flex items-center justify-between gap-3 border-t border-border pt-5">
          <Button
            type="button"
            variant="ghost"
            onClick={() => goTo(Math.max(step - 1, 0))}
            disabled={step === 0 || !!submitState}
          >
            <ArrowRightIcon data-icon="inline-start" /> مرحله‌ی قبل
          </Button>
          {current.key === "review" ? (
            createdId && submitError ? (
              <Button asChild size="lg">
                <Link href={`/business/places/${createdId}`}>تکمیل در داشبورد</Link>
              </Button>
            ) : (
              <Button
                type="button"
                size="lg"
                onClick={() => void submit()}
                disabled={!!submitState}
              >
                {submitState ? <Loader2Icon className="animate-spin" /> : <SendIcon />}
                ارسال برای بررسی
              </Button>
            )
          ) : (
            <Button
              type="button"
              size="lg"
              onClick={() => void next()}
              disabled={current.key === "account" && !isBusiness}
            >
              مرحله‌ی بعد <ArrowLeftIcon data-icon="inline-end" />
            </Button>
          )}
        </footer>
      </section>
    </div>
  );
}

function Stepper({ step, onJump }: { step: number; onJump: (i: number) => void }) {
  return (
    <nav aria-label="مراحل ثبت کسب‌وکار">
      <div className="mb-2 h-1.5 overflow-hidden rounded-full bg-muted sm:hidden">
        <div
          className="h-full rounded-full bg-primary transition-all"
          style={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
        />
      </div>
      <ol className="hidden grid-cols-8 gap-2 sm:grid">
        {STEPS.map((s, i) => {
          const done = i < step;
          const active = i === step;
          return (
            <li key={s.key}>
              <button
                type="button"
                onClick={() => onJump(i)}
                disabled={!done}
                aria-current={active ? "step" : undefined}
                className="flex w-full flex-col items-center gap-1.5 text-center disabled:cursor-default"
              >
                <span
                  className={cn(
                    "flex size-8 items-center justify-center rounded-full text-sm font-semibold transition-colors",
                    done && "bg-primary text-primary-foreground",
                    active && "bg-secondary text-primary ring-2 ring-primary",
                    !done && !active && "bg-muted text-muted-foreground",
                  )}
                >
                  {done ? <CheckIcon className="size-4" /> : toFaDigits(i + 1)}
                </span>
                <span
                  className={cn(
                    "text-[11px] leading-4",
                    active ? "font-semibold" : "text-muted-foreground",
                  )}
                >
                  {s.title}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function AccountStep({ onDone }: { onDone: () => void }) {
  const { user } = useSession();
  const become = useBecomeBusiness();
  const registerUser = useRegister();
  const [values, setValues] = useState({ name: "", identifier: "", password: "" });
  const [error, setError] = useState<string | null>(null);

  if (user && (user.role === "business_owner" || user.role === "admin")) {
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-secondary/60 p-4">
        <CheckCircle2Icon className="size-6 text-primary" aria-hidden />
        <p className="leading-7">
          با حساب <strong>{user.name || user.email || toFaDigits(user.phone ?? "")}</strong> (
          {roleLabels[user.role]}) وارد شده‌اید. به مرحله‌ی بعد بروید.
        </p>
      </div>
    );
  }

  if (user) {
    return (
      <div className="space-y-4">
        <p className="leading-8 text-muted-foreground">
          با حساب کاربری عادی وارد شده‌اید. برای ثبت کسب‌وکار، حسابتان به «صاحب کسب‌وکار» ارتقا پیدا
          می‌کند؛ بقیه‌ی امکانات مثل گفتگو و ذخیره‌ها سر جایشان می‌مانند.
        </p>
        {error && <FormAlert message={error} />}
        <Button
          type="button"
          size="lg"
          disabled={become.isPending}
          onClick={() =>
            become.mutate(undefined, {
              onSuccess: onDone,
              onError: (e) => setError(errorMessage(e)),
            })
          }
        >
          {become.isPending && <Loader2Icon className="animate-spin" />}
          ادامه به‌عنوان صاحب کسب‌وکار
        </Button>
      </div>
    );
  }

  const submitAccount = async () => {
    setError(null);
    const identifier = identifierSchema.safeParse(values.identifier);
    const password = passwordSchema.safeParse(values.password);
    if (!identifier.success) return setError(identifier.error.issues[0].message);
    if (!password.success) return setError(password.error.issues[0].message);
    try {
      await registerUser.mutateAsync({
        name: values.name,
        identifier: identifier.data,
        password: password.data,
        role: "business_owner",
      });
      onDone();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <div className="grid gap-4 sm:max-w-md">
      <p className="text-muted-foreground">
        اول یک حساب بسازید. حساب دارید؟{" "}
        <Link
          href="/login?next=/business/register"
          className="font-medium text-primary hover:underline"
        >
          وارد شوید
        </Link>
      </p>
      {error && <FormAlert message={error} />}
      <div className="grid gap-2">
        <Label htmlFor="acc-name">نام و نام خانوادگی</Label>
        <Input
          id="acc-name"
          className="h-11"
          autoComplete="name"
          value={values.name}
          onChange={(e) => setValues({ ...values, name: e.target.value })}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="acc-id">ایمیل یا شماره موبایل</Label>
        <Input
          id="acc-id"
          dir="ltr"
          className="h-11 text-start"
          autoComplete="username"
          value={values.identifier}
          onChange={(e) => setValues({ ...values, identifier: e.target.value })}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="acc-pass">رمز عبور</Label>
        <Input
          id="acc-pass"
          type="password"
          dir="ltr"
          className="h-11 text-start"
          autoComplete="new-password"
          value={values.password}
          onChange={(e) => setValues({ ...values, password: e.target.value })}
        />
        <p className="text-xs text-muted-foreground">حداقل ۸ کاراکتر، ترکیبی از حرف و عدد.</p>
      </div>
      <Button
        type="button"
        size="lg"
        onClick={() => void submitAccount()}
        disabled={registerUser.isPending}
      >
        {registerUser.isPending && <Loader2Icon className="animate-spin" />}
        ساخت حساب و ادامه
      </Button>
    </div>
  );
}

function ItemsStep({
  menuQr,
  setMenuQr,
  menu,
  setMenu,
  activities,
  setActivities,
}: {
  menuQr: File | null;
  setMenuQr: (f: File | null) => void;
  menu: MenuDraft[];
  setMenu: (m: MenuDraft[]) => void;
  activities: ActivityDraft[];
  setActivities: (a: ActivityDraft[]) => void;
}) {
  const { categories } = useTaxonomy();
  const {
    register,
    watch,
    formState: { errors },
  } = useFormContext<PlaceFormInput>();
  const categorySlug = watch("category");
  const kind = categories.find((c) => c.slug === categorySlug)?.kind;
  const limits = itemLimitsForKind(kind);
  const showMenu = kind === "food" || !kind || menu.length > 0;
  const showActivities = kind !== "food" || activities.length > 0;

  return (
    <div className="space-y-8">
      <p className="text-sm leading-7 text-muted-foreground">
        قیمت‌ها و آیتم‌هایی که اینجا ثبت می‌کنید مستقیماً در پیشنهادهای دستیار و محاسبه‌ی بودجه‌ی
        سفر استفاده می‌شوند. بعداً هم از داشبورد قابل ویرایش‌اند.
      </p>
      {showMenu && (
        <section className="space-y-3" aria-labelledby="menu-title">
          <h3 id="menu-title" className="font-semibold">
            منو
          </h3>
          <MenuLinkFields
            urlField={register("menu_url")}
            urlError={errors.menu_url?.message}
            qrPicker={
              <ImagePicker
                label="QR کد منو"
                aspect="square"
                file={menuQr}
                onChange={setMenuQr}
                hint="تصویر QR منوی آنلاین"
              />
            }
          />
          <LimitHeading title="آیتم‌های شاخص منو" count={menu.length} limit={limits.menu} />
          <DraftList
            items={menu.map((m) => ({
              key: m.key,
              title: m.name,
              meta: `${MENU_SECTIONS.find((s) => s.value === m.section)?.label} · ${formatToman(m.price)}`,
              star: m.is_signature,
              file: m.image,
            }))}
            onRemove={(key) => setMenu(menu.filter((m) => m.key !== key))}
          />
          {menu.length < limits.menu ? (
            <MenuItemForm
              defaultSection={categorySlug === "cafe" ? "hot_drink" : "main"}
              onSubmit={(v) => setMenu([...menu, { key: newKey(), ...v }])}
            />
          ) : (
            <LimitReached limit={limits.menu} what="آیتم منو" />
          )}
        </section>
      )}
      {showActivities && (
        <section className="space-y-3" aria-labelledby="activities-title">
          <h3 id="activities-title" className="font-semibold">
            {kind === "shopping" ? "محصولات شاخص و قیمت‌ها" : "فعالیت‌ها و خدمات تفریحی"}
          </h3>
          <DraftList
            items={activities.map((a) => ({
              key: a.key,
              title: a.name,
              meta: `${a.price ? formatToman(a.price) : "رایگان"}${a.price_unit && a.price ? ` · ${a.price_unit}` : ""}`,
              file: a.image,
            }))}
            onRemove={(key) => setActivities(activities.filter((a) => a.key !== key))}
          />
          {limits.activities != null && (
            <LimitHeading count={activities.length} limit={limits.activities} />
          )}
          {limits.activities == null || activities.length < limits.activities ? (
            <ActivityForm
              onSubmit={(v) => setActivities([...activities, { key: newKey(), ...v }])}
            />
          ) : (
            <LimitReached limit={limits.activities} what="محصول" />
          )}
        </section>
      )}
    </div>
  );
}

function DraftList({
  items,
  onRemove,
}: {
  items: { key: string; title: string; meta: string; star?: boolean; file: File | null }[];
  onRemove: (key: string) => void;
}) {
  if (!items.length)
    return <p className="text-sm text-muted-foreground">هنوز موردی اضافه نشده است.</p>;
  return (
    <ul className="divide-y divide-border rounded-2xl border border-border">
      {items.map((item) => (
        <li key={item.key} className="flex items-center gap-3 p-3">
          <DraftThumb file={item.file} />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 font-medium">
              {item.title}
              {item.star && (
                <StarIcon className="size-3.5 fill-saffron text-saffron" aria-label="غذای شاخص" />
              )}
            </p>
            <p className="text-xs text-muted-foreground">{item.meta}</p>
          </div>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            aria-label={`حذف ${item.title}`}
            onClick={() => onRemove(item.key)}
          >
            <Trash2Icon />
          </Button>
        </li>
      ))}
    </ul>
  );
}

function DraftThumb({ file }: { file: File | null }) {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  if (!url) return <span className="size-10 shrink-0 rounded-lg bg-muted" aria-hidden />;
  // eslint-disable-next-line @next/next/no-img-element -- local blob preview
  return <img src={url} alt="" className="size-10 shrink-0 rounded-lg object-cover" />;
}

function ReviewStep({
  logo,
  cover,
  galleryCount,
  menuQr,
  menu,
  activities,
  onEdit,
}: {
  logo: File | null;
  cover: File | null;
  galleryCount: number;
  menuQr: File | null;
  menu: MenuDraft[];
  activities: ActivityDraft[];
  onEdit: (step: number) => void;
}) {
  const v = useFormContext<PlaceFormInput>().getValues();
  const { categories, tags } = useTaxonomy();
  const openDays = DAYS.filter((d) => (v.opening_hours[d.key] ?? []).length > 0).length;
  const rows: { step: number; title: string; lines: string[] }[] = [
    {
      step: 1,
      title: "اطلاعات کسب‌وکار",
      lines: [
        v.name,
        categories.find((c) => c.slug === v.category)?.name ?? "—",
        v.tags.map((t) => tags.find((x) => x.slug === t)?.name ?? t).join("، ") || "بدون تگ",
        `هزینه‌ی هر نفر: ${v.avg_cost_per_person ? formatToman(Number(v.avg_cost_per_person)) : "—"}`,
      ],
    },
    {
      step: 2,
      title: "موقعیت",
      lines: [v.address, v.latitude != null ? "نقطه روی نقشه انتخاب شده" : "بدون نقطه روی نقشه"],
    },
    {
      step: 3,
      title: "راه‌های ارتباطی",
      lines: [
        [v.phone, v.website, v.instagram && `@${v.instagram}`].filter(Boolean).join(" · ") || "—",
      ],
    },
    { step: 4, title: "ساعت کاری", lines: [`${toFaDigits(openDays)} روز در هفته باز`] },
    {
      step: 5,
      title: "عکس‌ها",
      lines: [
        `${logo ? "لوگو ✓" : "بدون لوگو"} · ${cover ? "کاور ✓" : "بدون کاور"} · ${toFaDigits(galleryCount)} عکس گالری`,
      ],
    },
    {
      step: 6,
      title: "منو و فعالیت‌ها",
      lines: [
        `${v.menu_url ? "لینک منو ✓" : "بدون لینک منو"} · ${menuQr ? "QR منو ✓" : "بدون QR"}`,
        `${toFaDigits(menu.length)} آیتم منو · ${toFaDigits(activities.length)} فعالیت/محصول`,
      ],
    },
  ];
  return (
    <div className="space-y-4">
      <ul className="divide-y divide-border rounded-2xl border border-border">
        {rows.map((row) => (
          <li key={row.step} className="flex items-start justify-between gap-3 p-4">
            <div className="min-w-0 space-y-1">
              <p className="font-semibold">{row.title}</p>
              {row.lines.map((line, i) => (
                <p key={i} className="truncate text-sm text-muted-foreground">
                  {line}
                </p>
              ))}
            </div>
            <Button type="button" variant="ghost" size="sm" onClick={() => onEdit(row.step)}>
              ویرایش
            </Button>
          </li>
        ))}
      </ul>
      {!cover && (
        <p className="rounded-xl bg-accent/60 p-3 text-sm leading-7 text-accent-foreground">
          پیشنهاد: کسب‌وکارهای دارای عکس کاور بیشتر دیده می‌شوند؛ کارت‌های پیشنهادی دستیار
          تصویرمحورند.
        </p>
      )}
      <p className="text-sm leading-7 text-muted-foreground">
        پس از ارسال، کسب‌وکار شما «در انتظار تأیید» قرار می‌گیرد و بعد از بررسی تیم ما نمایش داده
        می‌شود. نتیجه و یادداشت‌های بررسی در داشبوردتان دیده می‌شود.
      </p>
    </div>
  );
}

function SuccessScreen({ onDashboard }: { onDashboard: () => void }) {
  return (
    <div className="flex animate-in flex-col items-center gap-5 rounded-3xl border border-border bg-card px-6 py-14 text-center shadow-soft duration-500 zoom-in-95 fade-in">
      <span className="flex size-16 items-center justify-center rounded-full bg-secondary text-primary">
        <CheckCircle2Icon className="size-9" />
      </span>
      <div className="space-y-2">
        <h2 className="text-2xl font-bold">کسب‌وکار شما ثبت شد!</h2>
        <p className="mx-auto max-w-md leading-8 text-muted-foreground">
          اطلاعات برای بررسی ارسال شد. معمولاً ظرف یک تا دو روز کاری نتیجه را در داشبورد خواهید دید.
        </p>
      </div>
      <Button size="lg" onClick={onDashboard}>
        رفتن به داشبورد
      </Button>
    </div>
  );
}
