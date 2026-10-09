"use client";

import { Loader2Icon } from "lucide-react";
import { useState } from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ApiError, errorMessage } from "@/lib/api/errors";
import { toEnDigits } from "@/lib/format";

export type FieldSpec =
  | { name: string; label: string; type: "text"; ltr?: boolean; required?: boolean; hint?: string }
  | { name: string; label: string; type: "number"; step?: number }
  | {
      name: string;
      label: string;
      type: "select";
      options: [string, string][];
      allowEmpty?: string;
    }
  | { name: string; label: string; type: "switch" };

export type EntityValues = Record<string, string | number | boolean | null>;

/** Small create/edit dialog for taxonomy & geography rows; shows server field errors inline. */
export function EntityDialog({
  open,
  onOpenChange,
  title,
  fields,
  initial,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  fields: FieldSpec[];
  initial: EntityValues;
  onSubmit: (values: EntityValues) => Promise<void>;
}) {
  const [values, setValues] = useState<EntityValues>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (name: string, value: EntityValues[string]) =>
    setValues((v) => ({ ...v, [name]: value }));

  const submit = async () => {
    const missing = fields.filter(
      (f) => f.type === "text" && f.required && !String(values[f.name] ?? "").trim(),
    );
    if (missing.length) {
      setErrors(Object.fromEntries(missing.map((f) => [f.name, "این فیلد لازم است."])));
      return;
    }
    setBusy(true);
    setErrors({});
    setFormError(null);
    try {
      await onSubmit(values);
      onOpenChange(false);
    } catch (e) {
      if (e instanceof ApiError && Object.keys(e.fieldErrors).length) {
        setErrors(Object.fromEntries(Object.entries(e.fieldErrors).map(([k, v]) => [k, v[0]])));
      }
      setFormError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="sr-only">ویرایش اطلاعات</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          {fields.map((f) => {
            const id = `entity-${f.name}`;
            const error = errors[f.name];
            return (
              <div key={f.name} className="grid gap-1.5">
                {f.type === "switch" ? (
                  <label className="flex items-center gap-2 text-sm">
                    <Switch
                      checked={Boolean(values[f.name])}
                      onCheckedChange={(c) => set(f.name, c)}
                    />
                    {f.label}
                  </label>
                ) : (
                  <Label htmlFor={id}>{f.label}</Label>
                )}
                {f.type === "text" && (
                  <Input
                    id={id}
                    dir={f.ltr ? "ltr" : undefined}
                    className={f.ltr ? "text-start" : undefined}
                    value={String(values[f.name] ?? "")}
                    onChange={(e) => set(f.name, e.target.value)}
                    aria-invalid={!!error}
                  />
                )}
                {f.type === "number" && (
                  <Input
                    id={id}
                    dir="ltr"
                    inputMode="decimal"
                    className="text-start"
                    value={
                      values[f.name] === null || values[f.name] === undefined
                        ? ""
                        : String(values[f.name])
                    }
                    onChange={(e) => {
                      const raw = toEnDigits(e.target.value).trim();
                      set(f.name, raw === "" ? null : raw);
                    }}
                    aria-invalid={!!error}
                  />
                )}
                {f.type === "select" && (
                  <Select
                    value={String(values[f.name] ?? "__none")}
                    onValueChange={(v) => set(f.name, v === "__none" ? null : v)}
                  >
                    <SelectTrigger id={id} className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {f.allowEmpty && <SelectItem value="__none">{f.allowEmpty}</SelectItem>}
                      {f.options.map(([v, l]) => (
                        <SelectItem key={v} value={v}>
                          {l}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                {f.type === "text" && f.hint && !error && (
                  <p className="text-xs text-muted-foreground">{f.hint}</p>
                )}
                {error && (
                  <p role="alert" className="text-sm text-destructive">
                    {error}
                  </p>
                )}
              </div>
            );
          })}
          {formError && !Object.keys(errors).length && (
            <p role="alert" className="text-sm text-destructive">
              {formError}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              انصراف
            </Button>
            <Button type="submit" disabled={busy}>
              {busy && <Loader2Icon className="animate-spin" />} ذخیره
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Convert numeric-string fields to numbers before sending. */
export function numeric(values: EntityValues, names: string[]): EntityValues {
  const out = { ...values };
  for (const n of names) {
    const v = out[n];
    out[n] = v === null || v === "" || v === undefined ? null : Number(v);
  }
  return out;
}
