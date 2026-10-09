"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  EllipsisIcon,
  MessageSquarePlusIcon,
  PencilIcon,
  PinIcon,
  PinOffIcon,
  SearchIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { errorMessage } from "@/lib/api/errors";
import { chatApi, chatKeys } from "@/lib/chat/api";
import type { Conversation } from "@/lib/chat/types";
import { cn } from "@/lib/utils";

import { useChat } from "./chat-provider";

const GROUP_ORDER = ["سنجاق‌شده", "امروز", "دیروز", "۷ روز گذشته", "۳۰ روز گذشته", "قدیمی‌تر"];

function tehranDayNumber(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
  return Math.floor(Date.parse(`${parts}T00:00:00Z`) / 86_400_000);
}

function groupConversations(items: Conversation[]) {
  const today = tehranDayNumber(new Date());
  const groups = new Map<string, Conversation[]>();
  for (const c of items) {
    let label: string;
    if (c.is_pinned) label = "سنجاق‌شده";
    else {
      const diff = today - tehranDayNumber(new Date(c.last_message_at || c.updated_at));
      label =
        diff <= 0
          ? "امروز"
          : diff === 1
            ? "دیروز"
            : diff <= 7
              ? "۷ روز گذشته"
              : diff <= 30
                ? "۳۰ روز گذشته"
                : "قدیمی‌تر";
    }
    groups.set(label, [...(groups.get(label) ?? []), c]);
  }
  return GROUP_ORDER.filter((g) => groups.has(g)).map((g) => ({ label: g, items: groups.get(g)! }));
}

export function ConversationSidebar({ onNavigate }: { onNavigate?: () => void }) {
  const [search, setSearch] = useState("");
  const q = useDeferredValue(search.trim());
  const { conversationId: activeId, newChat } = useChat();

  const query = useQuery({
    queryKey: chatKeys.conversations(q),
    queryFn: () => chatApi.list(q),
    placeholderData: (prev) => prev,
  });
  const conversations = query.data?.results ?? [];

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-3 p-3">
        <Button asChild className="h-10 w-full justify-start gap-2 rounded-xl" variant="outline">
          <Link
            href="/chat"
            onClick={() => {
              newChat();
              onNavigate?.();
            }}
          >
            <MessageSquarePlusIcon className="size-4" />
            گفتگوی جدید
          </Link>
        </Button>
        <div className="relative">
          <SearchIcon
            className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جستجو در گفتگوها"
            aria-label="جستجو در گفتگوها"
            className="h-9 rounded-lg bg-background ps-9 pe-8"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute end-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
              aria-label="پاک کردن جستجو"
            >
              <XIcon className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      <nav
        aria-label="تاریخچه‌ی گفتگوها"
        className="flex-1 scrollbar-thin overflow-y-auto px-2 pb-4"
      >
        {query.isPending ? (
          <div className="space-y-2 px-1 pt-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-8 w-full rounded-lg" />
            ))}
          </div>
        ) : query.isError ? (
          <p className="px-3 py-6 text-center text-sm text-muted-foreground">
            {errorMessage(query.error)}
          </p>
        ) : conversations.length === 0 ? (
          <p className="px-3 py-8 text-center text-sm leading-7 text-muted-foreground">
            {q ? "گفتگویی با این عنوان پیدا نشد." : "هنوز گفتگویی نداری. اولین سؤالت را بپرس!"}
          </p>
        ) : (
          groupConversations(conversations).map((group) => (
            <section key={group.label} className="mt-3 first:mt-1">
              <h3 className="px-3 pb-1 text-xs font-medium text-muted-foreground">{group.label}</h3>
              <ul className="space-y-0.5">
                {group.items.map((c) => (
                  <ConversationItem
                    key={c.id}
                    conversation={c}
                    active={c.id === activeId}
                    onNavigate={onNavigate}
                  />
                ))}
              </ul>
            </section>
          ))
        )}
      </nav>
    </div>
  );
}

function ConversationItem({
  conversation,
  active,
  onNavigate,
}: {
  conversation: Conversation;
  active: boolean;
  onNavigate?: () => void;
}) {
  const qc = useQueryClient();
  const router = useRouter();
  const { newChat } = useChat();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(conversation.title);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  const refresh = () => qc.invalidateQueries({ queryKey: chatKeys.allConversations });

  const update = useMutation({
    mutationFn: (body: Partial<Pick<Conversation, "title" | "is_pinned">>) =>
      chatApi.update(conversation.id, body),
    onSuccess: refresh,
    onError: (e) => toast.error(errorMessage(e)),
  });

  const remove = useMutation({
    mutationFn: () => chatApi.remove(conversation.id),
    onSuccess: () => {
      refresh();
      toast.success("گفتگو حذف شد.");
      if (active) {
        newChat();
        router.push("/chat");
      }
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const commitRename = () => {
    setEditing(false);
    const next = title.trim();
    if (next && next !== conversation.title) update.mutate({ title: next });
    else setTitle(conversation.title);
  };

  return (
    <li className="group/item relative">
      {editing ? (
        <input
          ref={inputRef}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={commitRename}
          onKeyDown={(e) => {
            if (e.key === "Enter") commitRename();
            if (e.key === "Escape") {
              setTitle(conversation.title);
              setEditing(false);
            }
          }}
          maxLength={120}
          aria-label="عنوان جدید گفتگو"
          className="h-9 w-full rounded-lg border border-primary bg-background px-3 text-sm outline-none"
        />
      ) : (
        <Link
          href={`/chat/${conversation.id}`}
          onClick={onNavigate}
          aria-current={active ? "page" : undefined}
          className={cn(
            "flex h-9 items-center gap-2 rounded-lg ps-3 pe-9 text-sm transition-colors",
            active
              ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
              : "text-foreground/85 hover:bg-sidebar-accent/70",
          )}
        >
          {conversation.is_pinned && (
            <PinIcon className="size-3 shrink-0 text-primary" aria-label="سنجاق‌شده" />
          )}
          <span className="truncate">{conversation.title || "گفتگوی بدون عنوان"}</span>
        </Link>
      )}

      {!editing && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`گزینه‌های ${conversation.title}`}
              className={cn(
                "absolute end-1 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-opacity hover:bg-background hover:text-foreground focus-visible:opacity-100 data-[state=open]:opacity-100",
                active
                  ? "opacity-100"
                  : "opacity-0 group-hover/item:opacity-100 max-md:opacity-100",
              )}
            >
              <EllipsisIcon className="size-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuItem onSelect={() => setEditing(true)}>
              <PencilIcon /> تغییر نام
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => update.mutate({ is_pinned: !conversation.is_pinned })}
            >
              {conversation.is_pinned ? (
                <>
                  <PinOffIcon /> برداشتن سنجاق
                </>
              ) : (
                <>
                  <PinIcon /> سنجاق کردن
                </>
              )}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => setConfirmDelete(true)}>
              <Trash2Icon /> حذف
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>این گفتگو حذف شود؟</AlertDialogTitle>
            <AlertDialogDescription>
              «{conversation.title}» و همه‌ی پیام‌هایش برای همیشه حذف می‌شود.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>انصراف</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => remove.mutate()}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              حذف گفتگو
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}
