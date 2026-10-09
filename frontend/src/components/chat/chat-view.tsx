"use client";

import { ArrowDownIcon, TriangleAlertIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";

import { EmptyState } from "@/components/common/empty-state";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useStickToBottom } from "@/hooks/use-stick-to-bottom";

import { useChat } from "./chat-provider";
import { Composer } from "./composer";
import { EmptyChat } from "./empty-chat";
import { AssistantMessage, UserMessage } from "./message";

export function ChatView({ routeId }: { routeId: string | null }) {
  const chat = useChat();
  const { scrollRef, contentRef, isAtBottom, scrollToBottom } = useStickToBottom();
  const autoSent = useRef(false);

  // Sync route → state (sidebar links, back/forward, direct visits).
  useEffect(() => {
    if (routeId) {
      if (routeId !== chat.conversationId) chat.openConversation(routeId);
    } else if (chat.conversationId && !chat.isStreaming) {
      chat.newChat();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeId]);

  // Landing page links: /chat?q=... sends the question once (read on mount only).
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q");
    if (q && !routeId && !autoSent.current && !chat.messages.length) {
      autoSent.current = true;
      window.history.replaceState(null, "", "/chat");
      void chat.send(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const send = (text: string) => {
    scrollToBottom();
    void chat.send(text);
  };

  const lastAssistantIndex = chat.messages.findLastIndex((m) => m.role === "assistant");
  // A /chat/<id> URL whose conversation isn't in state yet is "loading" (also on the server).
  const loading = chat.isLoading || (routeId !== null && routeId !== chat.conversationId);
  const empty = !chat.messages.length && !loading && !chat.loadError;

  return (
    <div className="relative flex h-full flex-col">
      <div ref={scrollRef} className="min-h-0 flex-1 scrollbar-thin overflow-y-auto">
        <div ref={contentRef} className="mx-auto w-full max-w-3xl px-4 pt-6 pb-10 sm:px-6">
          {loading ? (
            <ChatSkeleton />
          ) : chat.loadError ? (
            <EmptyState
              icon={TriangleAlertIcon}
              title="این گفتگو باز نشد"
              description={chat.loadError}
              action={
                <Button asChild>
                  <Link href="/chat">شروع گفتگوی جدید</Link>
                </Button>
              }
            />
          ) : empty ? (
            <EmptyChat onPick={send} />
          ) : (
            <ol
              className="space-y-8"
              aria-label="پیام‌های گفتگو"
              aria-live="polite"
              aria-busy={chat.isStreaming}
            >
              {chat.messages.map((message, index) => (
                <li key={message.id}>
                  {message.role === "user" ? (
                    <UserMessage message={message} />
                  ) : (
                    <AssistantMessage
                      message={message}
                      isLast={index === lastAssistantIndex}
                      canRegenerate={
                        index === lastAssistantIndex && !chat.isStreaming && !message.pending
                      }
                      onRegenerate={() => void chat.regenerate(message.id)}
                      onRetry={() => void chat.retry(message.id)}
                      onSuggestion={send}
                    />
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>

      {!isAtBottom && !empty && (
        <Button
          variant="outline"
          size="icon-lg"
          onClick={() => scrollToBottom("smooth")}
          className="absolute bottom-32 left-1/2 z-10 -translate-x-1/2 rounded-full shadow-lift"
          aria-label="رفتن به آخرین پیام"
        >
          <ArrowDownIcon className="size-4" />
        </Button>
      )}

      <div className="shrink-0 bg-gradient-to-t from-background via-background to-background/0 px-4 pt-2 pb-4 sm:px-6">
        <div className="mx-auto w-full max-w-3xl">
          <Composer
            onSend={send}
            onStop={chat.stop}
            isStreaming={chat.isStreaming}
            autoFocus={!routeId}
          />
          <p className="mt-2 text-center text-[11px] text-muted-foreground">
            پیشنهادها فقط از مکان‌های ثبت‌شده می‌آیند؛ قیمت‌ها و ساعت‌ها را پیش از رفتن بررسی کنید.
          </p>
        </div>
      </div>
    </div>
  );
}

function ChatSkeleton() {
  return (
    <div className="space-y-8" aria-busy="true" aria-label="در حال بارگذاری گفتگو">
      <Skeleton className="ms-auto h-12 w-2/3 rounded-2xl" />
      <div className="space-y-3">
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-4 w-2/3" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-72 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      </div>
    </div>
  );
}
