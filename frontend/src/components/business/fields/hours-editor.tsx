"use client";

import { CopyIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { Controller, useFormContext } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

import { DAYS, type PlaceFormInput } from "../schema";
import { Field, aria } from "./field";

type Hours = Record<string, [string, string][]>;

const PRESETS: { label: string; hours: [string, string][] }[] = [
  { label: "۱۰ تا ۲۲", hours: [["10:00", "22:00"]] },
  {
    label: "دو نوبت رستوران",
    hours: [
      ["12:00", "16:00"],
      ["19:00", "23:30"],
    ],
  },
  { label: "صبحانه ۷ تا ۱۳", hours: [["07:00", "13:00"]] },
  { label: "شبانه‌روزی", hours: [["00:00", "24:00"]] },
];

export function HoursEditor() {
  const {
    control,
    register,
    formState: { errors },
  } = useFormContext<PlaceFormInput>();

  return (
    <div className="grid gap-5">
      <Controller
        control={control}
        name="opening_hours"
        render={({ field }) => {
          const hours = field.value as Hours;
          const set = (next: Hours) => field.onChange(next);
          const applyAll = (intervals: [string, string][]) =>
            set(
              Object.fromEntries(
                DAYS.map((d) => [d.key, intervals.map((i) => [...i] as [string, string])]),
              ),
            );

          return (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm text-muted-foreground">الگوی آماده برای همه‌ی روزها:</span>
                {PRESETS.map((p) => (
                  <Button
                    key={p.label}
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => applyAll(p.hours)}
                  >
                    {p.label}
                  </Button>
                ))}
              </div>
              <ul className="divide-y divide-border rounded-2xl border border-border">
                {DAYS.map((day) => {
                  const intervals = hours[day.key] ?? [];
                  const open = intervals.length > 0;
                  return (
                    <li
                      key={day.key}
                      className="flex flex-col gap-3 p-3 sm:flex-row sm:items-start"
                    >
                      <div className="flex w-full items-center justify-between gap-3 sm:w-40 sm:pt-1.5">
                        <span className="font-medium">{day.label}</span>
                        <label className="flex items-center gap-2 text-sm text-muted-foreground">
                          <Switch
                            checked={open}
                            onCheckedChange={(checked) =>
                              set({ ...hours, [day.key]: checked ? [["10:00", "22:00"]] : [] })
                            }
                            aria-label={`${day.label} باز است`}
                          />
                          {open ? "باز" : "تعطیل"}
                        </label>
                      </div>
                      <div className={cn("flex flex-1 flex-col gap-2", !open && "hidden")}>
                        {intervals.map(([from, to], i) => (
                          <div key={i} className="flex items-center gap-2">
                            <Input
                              type="time"
                              dir="ltr"
                              value={from}
                              aria-label={`${day.label} ساعت شروع`}
                              className="h-10 w-32"
                              onChange={(e) => {
                                const next = intervals.map((iv, j) =>
                                  j === i ? [e.target.value, iv[1]] : iv,
                                ) as [string, string][];
                                set({ ...hours, [day.key]: next });
                              }}
                            />
                            <span className="text-sm text-muted-foreground">تا</span>
                            <Input
                              type="time"
                              dir="ltr"
                              value={to === "24:00" ? "23:59" : to}
                              aria-label={`${day.label} ساعت پایان`}
                              className="h-10 w-32"
                              onChange={(e) => {
                                const next = intervals.map((iv, j) =>
                                  j === i ? [iv[0], e.target.value] : iv,
                                ) as [string, string][];
                                set({ ...hours, [day.key]: next });
                              }}
                            />
                            {intervals.length > 1 && (
                              <Button
                                type="button"
                                size="icon-sm"
                                variant="ghost"
                                aria-label="حذف این بازه"
                                onClick={() =>
                                  set({ ...hours, [day.key]: intervals.filter((_, j) => j !== i) })
                                }
                              >
                                <Trash2Icon />
                              </Button>
                            )}
                          </div>
                        ))}
                        <div className="flex flex-wrap gap-1">
                          {intervals.length < 3 && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() =>
                                set({ ...hours, [day.key]: [...intervals, ["18:00", "23:00"]] })
                              }
                            >
                              <PlusIcon /> نوبت دوم
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => applyAll(intervals)}
                          >
                            <CopyIcon /> اعمال برای همه‌ی روزها
                          </Button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <p className="text-xs leading-5 text-muted-foreground">
                اگر ساعت پایان از ساعت شروع کمتر باشد (مثلاً ۱۸:۰۰ تا ۰۲:۰۰) یعنی تا بعد از نیمه‌شب
                باز هستید.
              </p>
            </div>
          );
        }}
      />
      <Field
        id="hours_note"
        label="توضیح ساعت کاری یا تعطیلات"
        optional
        error={errors.hours_note?.message}
      >
        <Input
          className="h-11"
          placeholder="مثلاً: سانس بانوان شنبه تا چهارشنبه ۸ تا ۱۴"
          {...aria("hours_note", errors.hours_note?.message)}
          {...register("hours_note")}
        />
      </Field>
    </div>
  );
}
