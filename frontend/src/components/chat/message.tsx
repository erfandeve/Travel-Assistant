"use client";

import { CheckIcon, CopyIcon, RefreshCwIcon, RotateCcwIcon, TriangleAlertIcon } from "lucide-react";
import { useState } from "react";

import { BlockRenderer } from "@/components/blocks/block-renderer";
import { LogoMark } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { ChatMessage } from "@/lib/chat/types";
import { cn } from "@/lib/utils";

import { RichText } from "./rich-text";
import { SuggestionChips } from "./suggestion-chips";
import { ThinkingIndicator } from "./thinking-indicator";

export function UserMessage({ message }: { message: ChatMessage }) {
  return (
    <div className="flex justify-start">
      {/* RTL: start = right, so user bubbles sit on the right like a messenger. */}
      <div className="max-w-[85%] rounded-2xl rounded-ss-md bg-primary px-4 py-2.5 leading-7 whitespace-pre-wrap text-primary-foreground shadow-soft sm:max-w-[75%]">
        {message.content}
      </div>
    </div>
  );
}

interface AssistantMessageProps {
  message: ChatMessage;
  isLast: boolean;
  canRegenerate: boolean;
  onRegenerate: () => void;
  onRetry: () => void;
  onSuggestion: (text: string) => void;
}

export function AssistantMessage({
  message,
  isLast,
  canRegenerate,
  onRegenerate,
  onRetry,
  onSuggestion,
}: AssistantMessageProps) {
  const streaming = message.status === "streaming";
  const showThinking = streaming && !message.content;

  return (
    <div className="flex gap-3">
      <span
        aria-hidden
        className="mt-1 flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary"
      >
        <LogoMark className="size-5" />
      </span>
      <div className="min-w-0 flex-1 space-y-4">
        {showThinking && <ThinkingIndicator label={message.statusLabel} />}
        {message.content && (
          <RichText text={message.content} caret={streaming && !message.blocks.length} />
        )}
        {streaming && message.content && message.statusLabel && (
          <ThinkingIndicator label={message.statusLabel} />
        )}

        <BlockRenderer blocks={message.blocks} messageId={message.id} />

        {message.status === "stopped" && (
          <p className="text-xs text-muted-foreground">پاسخ متوقف شد.</p>
        )}

        {message.status === "error" && (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/8 p-3 text-sm"
          >
            <TriangleAlertIcon className="size-4 shrink-0 text-destructive" aria-hidden />
            <span className="flex-1">
              {message.errorMessage || "دستیار در ساخت پاسخ به مشکل خورد. لطفاً دوباره تلاش کنید."}
            </span>
            {isLast && (
              <Button size="sm" variant="outline" onClick={onRetry}>
                <RotateCcwIcon /> تلاش دوباره
              </Button>
            )}
          </div>
        )}

        {!streaming &&
          message.status !== "error" &&
          (message.content || message.blocks.length > 0) && (
            <MessageActions
              text={message.content}
              canRegenerate={canRegenerate}
              onRegenerate={onRegenerate}
            />
          )}

        {isLast && !streaming && message.suggestions.length > 0 && (
          <SuggestionChips items={message.suggestions} onSelect={onSuggestion} />
        )}
      </div>
    </div>
  );
}

function MessageActions({
  text,
  canRegenerate,
  onRegenerate,
}: {
  text: string;
  canRegenerate: boolean;
  onRegenerate: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard can be blocked; nothing else to do */
    }
  };
  return (
    <div className="-ms-2 flex items-center gap-0.5 text-muted-foreground">
      <ActionButton label={copied ? "کپی شد" : "کپی متن"} onClick={copy} disabled={!text}>
        {copied ? <CheckIcon className="text-success" /> : <CopyIcon />}
      </ActionButton>
      {canRegenerate && (
        <ActionButton label="تولید دوباره‌ی پاسخ" onClick={onRegenerate}>
          <RefreshCwIcon />
        </ActionButton>
      )}
    </div>
  );
}

function ActionButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onClick}
          disabled={disabled}
          aria-label={label}
          className={cn("text-muted-foreground hover:text-foreground")}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
