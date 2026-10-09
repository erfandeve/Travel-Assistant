"use client";

import { forwardRef, type ComponentProps } from "react";

import { Input } from "@/components/ui/input";
import { formatNumber, toEnDigits } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Price input: accepts Persian digits, shows thousand separators, suffix «تومان». */
export const TomanInput = forwardRef<
  HTMLInputElement,
  Omit<ComponentProps<typeof Input>, "value" | "onChange"> & {
    value: string | number | undefined | null;
    onChange: (value: string) => void;
  }
>(function TomanInput({ value, onChange, className, ...props }, ref) {
  const digits = toEnDigits(String(value ?? "")).replace(/[^\d]/g, "");
  const display = digits ? formatNumber(Number(digits)) : "";
  return (
    <div className="relative">
      <Input
        ref={ref}
        inputMode="numeric"
        dir="ltr"
        value={display}
        onChange={(e) => onChange(toEnDigits(e.target.value).replace(/[^\d]/g, ""))}
        className={cn("h-11 pe-16 text-start", className)}
        {...props}
      />
      <span className="pointer-events-none absolute inset-y-0 end-3 flex items-center text-sm text-muted-foreground">
        تومان
      </span>
    </div>
  );
});
