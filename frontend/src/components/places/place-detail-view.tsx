"use client";

import {
  AtSignIcon,
  ClockIcon,
  ExternalLinkIcon,
  GlobeIcon,
  MapPinIcon,
  PhoneIcon,
  SparklesIcon,
  TimerIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Activity, MenuSection, PlaceDetail } from "@/lib/api/types";
import { formatToman, toFaDigits } from "@/lib/format";
import { cn } from "@/lib/utils";

import { ImageFallback, MediaImage } from "./media-image";
import { CostPerPerson, OpenStatus, RatingBadge, SampleBadge, mapUrl } from "./place-meta";
import { SavePlaceButton } from "./save-place-button";

export type PlaceTab = "about" | "menu" | "activities" | "hours";

const TODAY_KEY = (() => {
  // JS: 0=Sun … 6=Sat → backend keys
  const keys = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
  const tehran = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Tehran" }));
  return keys[tehran.getDay()];
})();

export function PlaceDetailView({
  place,
  initialTab = "about",
}: {
  place: PlaceDetail;
  initialTab?: PlaceTab;
}) {
  const gallery = [
    ...(place.cover ? [{ id: "cover", image: place.cover, caption: place.name }] : []),
    ...place.gallery.map((g) => ({ id: g.id, image: g.image, caption: g.caption })),
  ];
  const hasMenu = place.menu.length > 0 || !!place.menu_url || !!place.menu_qr;
  const hasActivities = place.activities.length > 0;
  const tab =
    (initialTab === "menu" && !hasMenu) || (initialTab === "activities" && !hasActivities)
      ? "about"
      : initialTab;

  return (
    <article className="flex flex-col">
      <Gallery images={gallery} name={place.name} />

      <header className="space-y-3 px-5 pt-5">
        <div className="flex items-start gap-3">
          {place.logo_thumb ? (
            <MediaImage
              src={place.logo_thumb}
              alt=""
              width={56}
              height={56}
              className="size-14 shrink-0 rounded-2xl border border-border shadow-soft"
            />
          ) : null}
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold">{place.name}</h2>
              {place.is_featured && (
                <Badge className="bg-saffron text-saffron-foreground">
                  <SparklesIcon /> ویژه
                </Badge>
              )}
              {place.is_sample && <SampleBadge className="border border-border" />}
            </div>
            <p className="text-sm text-muted-foreground">
              {place.category.name} · {place.city.name}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <RatingBadge avg={place.user_rating_avg} count={place.user_rating_count} />
          <CostPerPerson value={place.avg_cost_per_person} />
          <OpenStatus open={place.is_open_now} />
        </div>
        <div className="flex flex-wrap gap-2">
          <SavePlaceButton placeId={place.id} size="sm" className="border border-border" />
          <Button asChild variant="outline" size="sm">
            <a href={mapUrl(place)} target="_blank" rel="noopener noreferrer">
              <MapPinIcon /> نقشه
            </a>
          </Button>
          {place.phone && (
            <Button asChild variant="outline" size="sm">
              <a href={`tel:${place.phone}`}>
                <PhoneIcon /> تماس
              </a>
            </Button>
          )}
        </div>
      </header>

      <Tabs defaultValue={tab} className="mt-5 px-5 pb-8">
        <TabsList className="w-full">
          <TabsTrigger value="about">درباره</TabsTrigger>
          {hasMenu && <TabsTrigger value="menu">منو</TabsTrigger>}
          {hasActivities && <TabsTrigger value="activities">فعالیت‌ها</TabsTrigger>}
          <TabsTrigger value="hours">ساعت کاری</TabsTrigger>
        </TabsList>

        <TabsContent value="about" className="space-y-5 pt-4">
          {place.description && (
            <p className="leading-8 whitespace-pre-line text-foreground/90">{place.description}</p>
          )}
          <dl className="space-y-3 text-sm">
            <InfoRow icon={MapPinIcon} label="آدرس">
              {place.address}
              <a
                href={mapUrl(place)}
                target="_blank"
                rel="noopener noreferrer"
                className="ms-2 inline-flex items-center gap-1 text-primary hover:underline"
              >
                مسیریابی <ExternalLinkIcon className="size-3" />
              </a>
            </InfoRow>
            {place.phone && (
              <InfoRow icon={PhoneIcon} label="تلفن">
                <a href={`tel:${place.phone}`} className="ltr hover:underline">
                  {toFaDigits(place.phone)}
                </a>
              </InfoRow>
            )}
            {place.website && (
              <InfoRow icon={GlobeIcon} label="وب‌سایت">
                <a
                  href={place.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ltr text-primary hover:underline"
                >
                  {place.website.replace(/^https?:\/\//, "")}
                </a>
              </InfoRow>
            )}
            {place.instagram && (
              <InfoRow icon={AtSignIcon} label="اینستاگرام">
                <a
                  href={`https://instagram.com/${place.instagram}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ltr text-primary hover:underline"
                >
                  @{place.instagram}
                </a>
              </InfoRow>
            )}
          </dl>
        </TabsContent>

        {hasMenu && (
          <TabsContent value="menu" className="space-y-5 pt-4">
            {(place.menu_url || place.menu_qr) && (
              <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-border bg-muted/40 p-4">
                {place.menu_qr && (
                  <MediaImage
                    src={place.menu_qr}
                    alt={`QR کد منوی ${place.name}`}
                    width={112}
                    height={112}
                    className="size-28 rounded-xl bg-white object-contain p-1"
                  />
                )}
                <div className="space-y-2">
                  <p className="font-medium">منوی کامل</p>
                  <p className="text-sm text-muted-foreground">
                    {place.menu_qr
                      ? "QR کد را اسکن کنید یا منوی آنلاین را باز کنید."
                      : "همه‌ی آیتم‌ها و قیمت‌ها در منوی آنلاین."}
                  </p>
                  {place.menu_url && (
                    <Button asChild size="sm" variant="outline">
                      <a href={place.menu_url} target="_blank" rel="noopener noreferrer nofollow">
                        <ExternalLinkIcon />
                        مشاهده‌ی منوی کامل
                      </a>
                    </Button>
                  )}
                </div>
              </div>
            )}
            {place.menu.length > 0 && <MenuSections sections={place.menu} />}
          </TabsContent>
        )}

        {hasActivities && (
          <TabsContent value="activities" className="space-y-3 pt-4">
            {place.activities.map((a) => (
              <ActivityRow key={a.id} activity={a} />
            ))}
          </TabsContent>
        )}

        <TabsContent value="hours" className="pt-4">
          <ul className="divide-y divide-border rounded-xl border border-border">
            {place.opening_hours_display.map((d) => (
              <li
                key={d.day}
                className={cn(
                  "flex items-center justify-between px-4 py-2.5 text-sm",
                  d.day === TODAY_KEY && "bg-secondary/60 font-semibold",
                )}
              >
                <span>
                  {d.label}
                  {d.day === TODAY_KEY && (
                    <span className="ms-2 text-xs text-primary">(امروز)</span>
                  )}
                </span>
                <span className="text-muted-foreground">
                  {d.intervals === null
                    ? "نامشخص"
                    : d.intervals.length === 0
                      ? "تعطیل"
                      : d.intervals
                          .map(
                            ([a, b]) =>
                              `${toFaDigits(a)} تا ${toFaDigits(b === "24:00" ? "24:00" : b)}`,
                          )
                          .join("، ")}
                </span>
              </li>
            ))}
          </ul>
          {place.hours_note && (
            <p className="mt-3 flex gap-2 text-sm text-muted-foreground">
              <ClockIcon className="mt-0.5 size-4 shrink-0" /> {place.hours_note}
            </p>
          )}
        </TabsContent>
      </Tabs>
    </article>
  );
}

function InfoRow({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof MapPinIcon;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-3">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
      <div>
        <dt className="sr-only">{label}</dt>
        <dd className="leading-7">{children}</dd>
      </div>
    </div>
  );
}

function Gallery({
  images,
  name,
}: {
  images: { id: string; image: string; caption: string }[];
  name: string;
}) {
  if (!images.length) return <ImageFallback className="aspect-[16/9] w-full" label={name} />;
  return (
    <div
      className="flex snap-x snap-mandatory scrollbar-thin gap-2 overflow-x-auto"
      role="region"
      aria-label={`تصاویر ${name}`}
      tabIndex={0}
    >
      {images.map((img, i) => (
        <div
          key={img.id}
          className="relative aspect-[16/9] w-[88%] shrink-0 snap-center first:w-full first:only:w-full sm:w-[80%]"
        >
          <MediaImage
            src={img.image}
            alt={img.caption || `${name} — تصویر ${toFaDigits(i + 1)}`}
            fill
            sizes="(max-width: 640px) 90vw, 560px"
            priority={i === 0}
          />
        </div>
      ))}
    </div>
  );
}

export function MenuSections({
  sections,
  compact = false,
}: {
  sections: MenuSection[];
  compact?: boolean;
}) {
  return (
    <div className="space-y-6">
      {sections.map((section) => (
        <section key={section.section} aria-label={section.label}>
          <h3 className="mb-3 text-sm font-semibold text-muted-foreground">{section.label}</h3>
          <ul className={cn("grid gap-3", !compact && "sm:grid-cols-2")}>
            {section.items.map((item) => (
              <li
                key={item.id}
                className={cn(
                  "flex gap-3 rounded-xl border p-2.5",
                  item.is_signature
                    ? "border-saffron/60 bg-accent/50 shadow-soft"
                    : "border-border bg-card",
                )}
              >
                {item.image_thumb || item.image ? (
                  <MediaImage
                    src={(item.image_thumb || item.image)!}
                    alt=""
                    width={64}
                    height={64}
                    className="size-16 shrink-0 rounded-lg"
                  />
                ) : null}
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-medium">{item.name}</p>
                    {item.is_signature && (
                      <Badge className="shrink-0 bg-saffron text-[11px] text-saffron-foreground">
                        شاخص
                      </Badge>
                    )}
                  </div>
                  {item.description && (
                    <p className="line-clamp-2 text-xs leading-5 text-muted-foreground">
                      {item.description}
                    </p>
                  )}
                  <p className="mt-1 text-sm font-semibold text-primary">
                    {formatToman(item.price)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function ActivityRow({ activity }: { activity: Activity }) {
  return (
    <div className="flex gap-3 rounded-xl border border-border bg-card p-3">
      {activity.image_thumb ? (
        <MediaImage
          src={activity.image_thumb}
          alt=""
          width={96}
          height={60}
          className="h-16 w-24 shrink-0 rounded-lg"
        />
      ) : null}
      <div className="min-w-0 flex-1 space-y-1">
        <p className="font-medium">{activity.name}</p>
        {activity.description && (
          <p className="text-xs text-muted-foreground">{activity.description}</p>
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="text-sm font-semibold text-primary">
            {activity.price ? formatToman(activity.price) : "رایگان"}
          </span>
          {activity.price_unit && activity.price > 0 && <span>{activity.price_unit}</span>}
          {activity.duration_minutes && (
            <span className="inline-flex items-center gap-1">
              <TimerIcon className="size-3" /> {toFaDigits(activity.duration_minutes)} دقیقه
            </span>
          )}
          {activity.min_age && <span>از {toFaDigits(activity.min_age)} سال</span>}
        </div>
      </div>
    </div>
  );
}
