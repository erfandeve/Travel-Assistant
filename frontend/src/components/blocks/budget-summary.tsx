"use client";

import { ChevronDownIcon, WalletIcon } from "lucide-react";
import { useState } from "react";

import type { BudgetSummary as Budget } from "@/lib/chat/types";
import { formatToman, formatTomanCompact, toFaDigits } from "@/lib/format";
import { cn } from "@/lib/utils";

const BUCKETS = [
  { key: "fun", label: "تفریح", color: "bg-primary" },
  { key: "food", label: "غذا", color: "bg-saffron" },
  { key: "other", label: "سایر", color: "bg-muted-foreground" },
] as const;

function pct(part: number, whole: number) {
  return whole > 0 ? Math.min(100, Math.round((part / whole) * 100)) : 0;
}

/** Compact sticky bar + expandable breakdown. Always visible while scrolling the plan. */
export function BudgetSummary({ budget, className }: { budget: Budget; className?: string }) {
  const [expanded, setExpanded] = useState(false);
  const total = budget.total_budget;
  const spentPct = total ? pct(budget.total_cost, total) : 0;
  const over = budget.over_budget;

  return (
    <div
      className={cn(
        "rounded-xl border bg-card/95 shadow-soft backdrop-blur supports-[backdrop-filter]:bg-card/85",
        over ? "border-destructive/50" : "border-border",
        className,
      )}
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="flex w-full items-center gap-3 p-3 text-start"
      >
        <span
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-lg",
            over ? "bg-destructive/10 text-destructive" : "bg-secondary text-primary",
          )}
        >
          <WalletIcon className="size-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-baseline gap-x-1.5 text-sm">
            <span className="font-bold">{formatTomanCompact(budget.total_cost)}</span>
            {total ? (
              <span className="text-muted-foreground">از {formatTomanCompact(total)}</span>
            ) : (
              <span className="text-muted-foreground">هزینه‌ی تخمینی</span>
            )}
            {budget.remaining !== null && (
              <span
                className={cn(
                  "ms-auto text-xs font-semibold",
                  over ? "text-destructive" : "text-success",
                )}
              >
                {over
                  ? `${formatTomanCompact(-budget.remaining)} بیشتر از بودجه`
                  : `${formatTomanCompact(budget.remaining)} باقی‌مانده`}
              </span>
            )}
          </span>
          {total ? (
            <span
              className="mt-2 block h-1.5 overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-valuenow={spentPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="درصد مصرف بودجه"
            >
              <span
                className={cn(
                  "block h-full rounded-full transition-all",
                  over ? "bg-destructive" : "bg-primary",
                )}
                style={{ width: `${spentPct}%` }}
              />
            </span>
          ) : null}
        </span>
        <ChevronDownIcon
          className={cn(
            "size-4 shrink-0 text-muted-foreground transition-transform",
            expanded && "rotate-180",
          )}
          aria-hidden
        />
      </button>

      {expanded && (
        <div className="space-y-3 border-t border-border px-3 pt-3 pb-3.5">
          {BUCKETS.map(({ key, label, color }) => {
            const spent = budget.by_category[key];
            const target = key === "other" ? null : (budget.targets?.[key] ?? null);
            if (key === "other" && !spent) return null;
            return (
              <div key={key} className="space-y-1.5 text-sm">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <span className={cn("size-2 rounded-full", color)} aria-hidden />
                    {label}
                    {key !== "other" && (
                      <span className="text-xs text-muted-foreground">
                        (سهم{" "}
                        {toFaDigits(key === "fun" ? budget.split.fun_pct : budget.split.food_pct)}٪)
                      </span>
                    )}
                  </span>
                  <span>
                    <span className="font-semibold">{formatToman(spent)}</span>
                    {target ? (
                      <span className="text-xs text-muted-foreground">
                        {" "}
                        از {formatTomanCompact(target)}
                      </span>
                    ) : null}
                  </span>
                </div>
                {target ? (
                  <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn("h-full rounded-full", color)}
                      style={{ width: `${pct(spent, target)}%` }}
                    />
                  </div>
                ) : null}
              </div>
            );
          })}
          <p className="text-xs leading-6 text-muted-foreground">
            قیمت‌ها از اطلاعات ثبت‌شده‌ی هر مکان محاسبه شده و ممکن است تغییر کنند.
          </p>
        </div>
      )}
    </div>
  );
}
