"use client";

import { ArrowUpIcon, SquareIcon } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import { Button } from "@/components/ui/button";
import { toFaDigits } from "@/lib/format";
import { cn } from "@/lib/utils";

const MAX_CHARS = 2000;

export function Composer({
  onSend,
  onStop,
  isStreaming,
  autoFocus,
}: {
  onSend: (text: string) => void;
  onStop: () => void;
  isStreaming: boolean;
  autoFocus?: boolean;
}) {
  const [value, setValue] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);
  const coarse = useRef(false);

  useEffect(() => {
    coarse.current = window.matchMedia("(pointer: coarse)").matches;
    if (autoFocus && !coarse.current) ref.current?.focus();
  }, [autoFocus]);

  // Auto-grow up to ~8 lines.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 224)}px`;
  }, [value]);

  const tooLong = value.length > MAX_CHARS;
  const canSend = value.trim().length > 0 && !tooLong && !isStreaming;

  const submit = () => {
    if (!canSend) return;
    onSend(value.trim());
    setValue("");
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends on desktop; on touch keyboards Enter inserts a newline.
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && !coarse.current) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="relative rounded-3xl border border-border bg-card shadow-lift transition-colors focus-within:border-primary/50"
    >
      <label htmlFor="chat-input" className="sr-only">
        پیام خود را بنویسید
      </label>
      <textarea
        id="chat-input"
        ref={ref}
        rows={1}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder="مثلاً: آخر هفته با دوستام توی تهران کجا بریم؟"
        className="block max-h-56 w-full resize-none bg-transparent px-5 pt-4 pb-14 text-base leading-7 outline-none placeholder:text-muted-foreground/80"
        aria-invalid={tooLong}
      />
      <div className="absolute inset-x-3 bottom-2.5 flex items-center justify-between gap-2">
        <span
          className={cn(
            "ps-2 text-xs text-muted-foreground transition-opacity",
            value.length < MAX_CHARS * 0.8 && "opacity-0",
            tooLong && "text-destructive",
          )}
          aria-live="polite"
        >
          {toFaDigits(value.length)} / {toFaDigits(MAX_CHARS)}
        </span>
        {isStreaming ? (
          <Button
            type="button"
            size="icon-lg"
            onClick={onStop}
            className="rounded-full bg-foreground text-background hover:bg-foreground/85"
            aria-label="توقف تولید پاسخ"
          >
            <SquareIcon className="size-3.5 fill-current" />
          </Button>
        ) : (
          <Button
            type="submit"
            size="icon-lg"
            disabled={!canSend}
            className="rounded-full"
            aria-label="ارسال پیام"
          >
            <ArrowUpIcon className="size-5" />
          </Button>
        )}
      </div>
    </form>
  );
}
