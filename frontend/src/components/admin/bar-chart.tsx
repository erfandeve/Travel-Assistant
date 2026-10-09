"use client";

import { useState } from "react";

import { toFaDigits } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface BarDatum {
  key: string;
  label: string; // axis label (short)
  tooltip: string; // full date
  value: number;
}

/**
 * Single-series bar chart (one hue, so no legend — the title names it).
 * Thin bars with 4px rounded data-ends, 2px gaps, recessive baseline, per-bar hover/focus tooltip,
 * and a screen-reader table. In RTL, time naturally reads right → left.
 */
export function BarChart({
  title,
  data,
  format,
  height = 160,
}: {
  title: string;
  data: BarDatum[];
  format: (v: number) => string;
  height?: number;
}) {
  const [active, setActive] = useState<number | null>(null);
  // Scale to the real maximum (values can be fractions, e.g. dollars); avoid ÷0 for empty data.
  const max = Math.max(...data.map((d) => d.value)) || 1;
  const total = data.reduce((s, d) => s + d.value, 0);
  const labelEvery = Math.ceil(data.length / 7);

  return (
    <figure className="rounded-2xl border border-border bg-card p-5 shadow-soft">
      <figcaption className="mb-4 flex items-baseline justify-between gap-2">
        <span className="font-semibold">{title}</span>
        <span className="text-sm text-muted-foreground">جمع: {format(total)}</span>
      </figcaption>
      <div className="relative" style={{ height }} onMouseLeave={() => setActive(null)}>
        <div className="absolute inset-x-0 bottom-0 border-t border-border" aria-hidden />
        <ol className="flex h-full items-end gap-[2px]" aria-hidden>
          {data.map((d, i) => (
            <li
              key={d.key}
              className="group relative flex h-full flex-1 items-end"
              onMouseEnter={() => setActive(i)}
            >
              {/* full-height hit target, larger than the mark */}
              <div
                tabIndex={0}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                className="absolute inset-0 outline-none"
              />
              <div
                className={cn(
                  "w-full rounded-t-[4px] bg-primary transition-opacity",
                  active !== null && active !== i && "opacity-45",
                  d.value === 0 && "bg-muted",
                )}
                style={{ height: `${Math.max((d.value / max) * 100, d.value ? 2 : 1)}%` }}
              />
            </li>
          ))}
        </ol>
        {active !== null && (
          <div
            role="status"
            className="pointer-events-none absolute -top-2 z-10 -translate-y-full rounded-lg border border-border bg-popover px-2.5 py-1.5 text-xs shadow-lift"
            style={{
              insetInlineStart: `clamp(0px, calc(${((active + 0.5) / data.length) * 100}% - 60px), calc(100% - 120px))`,
            }}
          >
            <p className="text-muted-foreground">{data[active].tooltip}</p>
            <p className="font-semibold">{format(data[active].value)}</p>
          </div>
        )}
      </div>
      <div className="mt-2 flex gap-[2px] text-[10px] text-muted-foreground" aria-hidden>
        {data.map((d, i) => (
          <span key={d.key} className="flex-1 text-center">
            {(data.length - 1 - i) % labelEvery === 0 ? d.label : ""}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th>تاریخ</th>
            <th>مقدار</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.key}>
              <td>{d.tooltip}</td>
              <td>{format(d.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

export const faInt = (v: number) =>
  toFaDigits(Math.round(v).toLocaleString("en-US").replace(/,/g, "٬"));
