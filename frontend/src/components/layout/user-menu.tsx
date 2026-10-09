"use client";

import {
  BookmarkIcon,
  LogOutIcon,
  MessageCircleIcon,
  ShieldIcon,
  StoreIcon,
  UserIcon,
} from "lucide-react";
import Link from "next/link";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { roleLabels } from "@/config/site";
import { useLogout, useSession } from "@/hooks/use-session";
import { toFaDigits } from "@/lib/format";

function initials(name: string) {
  return name.trim().slice(0, 1) || "؟";
}

export function UserMenu() {
  const { user, isLoading } = useSession();
  const logout = useLogout();

  if (isLoading) return <Skeleton className="size-9 rounded-full" />;

  if (!user) {
    return (
      <div className="flex items-center gap-1.5">
        <Button asChild variant="ghost" size="lg">
          <Link href="/login">ورود</Link>
        </Button>
        <Button asChild size="lg" className="hidden sm:inline-flex">
          <Link href="/register">ثبت‌نام</Link>
        </Button>
      </div>
    );
  }

  const displayName =
    user.name || toFaDigits(user.phone ?? "") || user.email || user.username || "حساب من";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-lg"
          className="rounded-full"
          aria-label="منوی حساب کاربری"
        >
          <Avatar className="size-9">
            {user.avatar ? <AvatarImage src={user.avatar} alt="" /> : null}
            <AvatarFallback className="bg-secondary font-semibold text-secondary-foreground">
              {initials(displayName)}
            </AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          <span className="truncate font-semibold text-foreground">{displayName}</span>
          <span className="text-xs font-normal text-muted-foreground">{roleLabels[user.role]}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/chat">
            <MessageCircleIcon /> گفتگوها
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/saved">
            <BookmarkIcon /> ذخیره‌شده‌ها
          </Link>
        </DropdownMenuItem>
        {user.role !== "user" && (
          <DropdownMenuItem asChild>
            <Link href="/business/dashboard">
              <StoreIcon /> داشبورد کسب‌وکار
            </Link>
          </DropdownMenuItem>
        )}
        {user.role === "admin" && (
          <DropdownMenuItem asChild>
            <Link href="/admin">
              <ShieldIcon /> پنل مدیریت
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem asChild>
          <Link href="/profile">
            <UserIcon /> تنظیمات پروفایل
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          variant="destructive"
          disabled={logout.isPending}
          onSelect={() => logout.mutate()}
        >
          <LogOutIcon /> خروج
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
