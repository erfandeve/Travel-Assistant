"use client";

import { useQuery } from "@tanstack/react-query";
import { MessageSquarePlusIcon, PanelRightCloseIcon, PanelRightOpenIcon } from "lucide-react";
import Link from "next/link";
import { Suspense, useState, useSyncExternalStore, type ReactNode } from "react";

import { Logo } from "@/components/layout/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { UserMenu } from "@/components/layout/user-menu";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { chatApi, chatKeys } from "@/lib/chat/api";
import { cn } from "@/lib/utils";

import { useChat } from "./chat-provider";
import { ConversationSidebar } from "./conversation-sidebar";

const COLLAPSE_KEY = "chat-sidebar-collapsed";
const COLLAPSE_EVENT = "chat-sidebar-collapsed-change";

// Per-viewer UI preference kept in localStorage, read via useSyncExternalStore so the server
// render (expanded) and the client agree without a setState-in-effect flash.
function subscribeCollapsed(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(COLLAPSE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(COLLAPSE_EVENT, onChange);
  };
}

function readCollapsed() {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeCollapsed(value: boolean) {
  try {
    localStorage.setItem(COLLAPSE_KEY, value ? "1" : "0");
  } catch {
    /* storage unavailable: preference just won't persist */
  }
  window.dispatchEvent(new Event(COLLAPSE_EVENT));
}

export function ChatShell({ children }: { children: ReactNode }) {
  const collapsed = useSyncExternalStore(subscribeCollapsed, readCollapsed, () => false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const toggle = () => writeCollapsed(!collapsed);

  return (
    <div className="flex h-dvh overflow-hidden bg-background">
      {/* Desktop sidebar (start side = right in RTL) */}
      <aside
        className={cn(
          "hidden shrink-0 flex-col border-e border-sidebar-border bg-sidebar transition-[width] duration-200 md:flex",
          collapsed ? "w-0 overflow-hidden border-e-0" : "w-72",
        )}
        aria-label="نوار کناری گفتگوها"
        aria-hidden={collapsed}
        inert={collapsed}
      >
        <div className="flex h-14 items-center justify-between px-3">
          <Logo />
          <SidebarToggle collapsed={false} onClick={toggle} />
        </div>
        <div className="min-h-0 flex-1">
          <Suspense fallback={<SidebarSkeleton />}>
            <ConversationSidebar />
          </Suspense>
        </div>
      </aside>

      {/* Mobile sidebar */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="right" className="w-[86%] max-w-xs gap-0 bg-sidebar p-0">
          <SheetTitle className="sr-only">گفتگوها</SheetTitle>
          <div className="flex h-14 items-center px-4">
            <Logo />
          </div>
          <div className="min-h-0 flex-1">
            <Suspense fallback={<SidebarSkeleton />}>
              <ConversationSidebar onNavigate={() => setMobileOpen(false)} />
            </Suspense>
          </div>
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <Suspense fallback={<div className="h-14 shrink-0 border-b border-border/60" />}>
          <TopBar
            collapsed={collapsed}
            onToggleDesktop={toggle}
            onOpenMobile={() => setMobileOpen(true)}
          />
        </Suspense>
        <main id="main" className="min-h-0 flex-1">
          {children}
        </main>
      </div>
    </div>
  );
}

function SidebarToggle({ collapsed, onClick }: { collapsed: boolean; onClick: () => void }) {
  const label = collapsed ? "باز کردن نوار کناری" : "بستن نوار کناری";
  const Icon = collapsed ? PanelRightOpenIcon : PanelRightCloseIcon;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-lg" onClick={onClick} aria-label={label}>
          <Icon className="size-5" />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

function TopBar({
  collapsed,
  onToggleDesktop,
  onOpenMobile,
}: {
  collapsed: boolean;
  onToggleDesktop: () => void;
  onOpenMobile: () => void;
}) {
  const { conversationId: activeId, newChat } = useChat();
  const { data } = useQuery({
    queryKey: chatKeys.conversations(""),
    queryFn: () => chatApi.list(""),
  });
  const title = activeId ? data?.results.find((c) => c.id === activeId)?.title : null;

  return (
    <header className="flex h-14 shrink-0 items-center gap-1 border-b border-border/60 px-2 sm:px-3">
      <Button
        variant="ghost"
        size="icon-lg"
        className="md:hidden"
        onClick={onOpenMobile}
        aria-label="باز کردن گفتگوها"
      >
        <PanelRightOpenIcon className="size-5" />
      </Button>
      {collapsed && (
        <div className="hidden items-center gap-1 md:flex">
          <SidebarToggle collapsed onClick={onToggleDesktop} />
          <Button asChild variant="ghost" size="icon-lg" aria-label="گفتگوی جدید">
            <Link href="/chat" onClick={newChat}>
              <MessageSquarePlusIcon className="size-5" />
            </Link>
          </Button>
        </div>
      )}
      <h1 className="mx-2 min-w-0 flex-1 truncate text-sm font-medium text-muted-foreground">
        {title || ""}
      </h1>
      <Button asChild variant="ghost" size="icon-lg" className="md:hidden" aria-label="گفتگوی جدید">
        <Link href="/chat" onClick={newChat}>
          <MessageSquarePlusIcon className="size-5" />
        </Link>
      </Button>
      <ThemeToggle />
      <UserMenu />
    </header>
  );
}

function SidebarSkeleton() {
  return (
    <div className="space-y-3 p-3" aria-hidden>
      <Skeleton className="h-10 w-full rounded-xl" />
      <Skeleton className="h-9 w-full rounded-lg" />
      {Array.from({ length: 6 }).map((_, i) => (
        <Skeleton key={i} className="h-8 w-full rounded-lg" />
      ))}
    </div>
  );
}
