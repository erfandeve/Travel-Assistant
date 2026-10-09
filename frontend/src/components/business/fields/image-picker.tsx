"use client";

import { ImagePlusIcon, XIcon } from "lucide-react";
import { useEffect, useId, useMemo, useRef } from "react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";

import { ACCEPTED_IMAGES, validateImageFile } from "../schema";

function usePreview(file: File | null) {
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  return url;
}

interface SingleProps {
  label: string;
  hint?: string;
  file: File | null;
  existingUrl?: string | null;
  onChange: (file: File | null) => void;
  aspect?: "square" | "wide";
  className?: string;
}

/** One image (logo / cover) with preview; validates type and size before accepting. */
export function ImagePicker({
  label,
  hint,
  file,
  existingUrl,
  onChange,
  aspect = "wide",
  className,
}: SingleProps) {
  const id = useId();
  const preview = usePreview(file);
  const src = preview ?? existingUrl ?? null;

  return (
    <div className={cn("space-y-2", className)}>
      <span className="text-sm font-medium">{label}</span>
      <div
        className={cn(
          "relative overflow-hidden rounded-2xl border-2 border-dashed border-border bg-muted/40 transition-colors focus-within:border-primary hover:border-primary/50",
          aspect === "square" ? "aspect-square w-32" : "aspect-[16/9] w-full",
        )}
      >
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element -- local blob/remote preview
          <img src={src} alt="" className="absolute inset-0 size-full object-cover" />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 p-3 text-center text-muted-foreground">
            <ImagePlusIcon className="size-6" aria-hidden />
            <span className="text-xs">انتخاب تصویر</span>
          </div>
        )}
        <input
          id={id}
          type="file"
          accept={ACCEPTED_IMAGES}
          aria-label={label}
          className="absolute inset-0 cursor-pointer opacity-0"
          onChange={(e) => {
            const picked = e.target.files?.[0];
            e.target.value = "";
            if (!picked) return;
            const error = validateImageFile(picked);
            if (error) return void toast.error(error);
            onChange(picked);
          }}
        />
        {file && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="absolute end-2 top-2 z-10 rounded-full bg-background/90 p-1 shadow-soft"
            aria-label="حذف تصویر انتخاب‌شده"
          >
            <XIcon className="size-4" />
          </button>
        )}
      </div>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Multiple images (gallery) with removable thumbnails. */
export function GalleryPicker({
  files,
  onChange,
  max = 10,
}: {
  files: File[];
  onChange: (files: File[]) => void;
  max?: number;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-3">
      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
        {files.map((file, i) => (
          <GalleryThumb
            key={`${file.name}-${file.lastModified}-${i}`}
            file={file}
            onRemove={() => onChange(files.filter((_, j) => j !== i))}
          />
        ))}
        {files.length < max && (
          <li>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-border text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
            >
              <ImagePlusIcon className="size-5" aria-hidden />
              <span className="text-xs">افزودن عکس</span>
            </button>
          </li>
        )}
      </ul>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPTED_IMAGES}
        className="sr-only"
        aria-label="افزودن عکس به گالری"
        onChange={(e) => {
          const picked = Array.from(e.target.files ?? []);
          e.target.value = "";
          const valid: File[] = [];
          for (const f of picked) {
            const error = validateImageFile(f);
            if (error) toast.error(`${f.name}: ${error}`);
            else valid.push(f);
          }
          onChange([...files, ...valid].slice(0, max));
        }}
      />
      <p className="text-xs text-muted-foreground">حداکثر {max} عکس؛ هر عکس تا ۵ مگابایت.</p>
    </div>
  );
}

function GalleryThumb({ file, onRemove }: { file: File; onRemove: () => void }) {
  const url = usePreview(file);
  return (
    <li className="relative aspect-square overflow-hidden rounded-xl border border-border">
      {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview */}
      {url && <img src={url} alt="" className="size-full object-cover" />}
      <button
        type="button"
        onClick={onRemove}
        className="absolute end-1.5 top-1.5 rounded-full bg-background/90 p-1 shadow-soft"
        aria-label="حذف عکس"
      >
        <XIcon className="size-3.5" />
      </button>
    </li>
  );
}
