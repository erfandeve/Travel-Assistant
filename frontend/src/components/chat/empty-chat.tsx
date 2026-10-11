"use client";

import { useQuery } from "@tanstack/react-query";

import { LogoMark } from "@/components/layout/logo";
import { Skeleton } from "@/components/ui/skeleton";
import { useHydrated } from "@/hooks/use-hydrated";
import { useSession } from "@/hooks/use-session";
import { chatApi, chatKeys } from "@/lib/chat/api";

export function EmptyChat({ onPick }: { onPick: (text: string) => void }) {
  const { user } = useSession();
  const hydrated = useHydrated();
  const { data, isPending } = useQuery({
    queryKey: chatKeys.suggestions,
    queryFn: chatApi.suggestions,
    staleTime: 10 * 60_000,
  });
  const firstName = hydrated ? user?.name?.split(" ")[0] : undefined;

  return (
    // CSS (not JS) entrance animation: server-rendered content stays visible before hydration.
    <div className="flex animate-in flex-col items-center gap-8 px-4 pt-[12vh] text-center duration-500 fade-in slide-in-from-bottom-2 motion-reduce:animate-none">
      <LogoMark className="size-14 shadow-lift" />
      <div className="space-y-2">
        <h2 className="text-2xl font-bold sm:text-3xl">
          {firstName ? `سلام ${firstName}! من فایندو هستم` : "سلام! من فایندو هستم"}
        </h2>
        <p className="mx-auto max-w-md leading-8 text-muted-foreground">
          بگو کجا می‌خوای بری؛ شهر، بودجه و حال‌وهوای سفرت را بگو تا برنامه بچینم، یا بپرس نزدیکت
          کجا غذای خوب پیدا می‌شود.
        </p>
      </div>
      <ul className="grid w-full max-w-2xl gap-3 sm:grid-cols-2" aria-label="نمونه سؤال‌ها">
        {isPending
          ? Array.from({ length: 4 }).map((_, i) => (
              <li key={i}>
                <Skeleton className="h-20 rounded-2xl" />
              </li>
            ))
          : data?.prompts.map((prompt, i) => (
              <li
                key={prompt}
                className="animate-in duration-500 fill-mode-both fade-in slide-in-from-bottom-1"
                style={{ animationDelay: `${i * 50}ms` }}
              >
                <button
                  type="button"
                  onClick={() => onPick(prompt)}
                  className="h-full w-full rounded-2xl border border-border bg-card p-4 text-start text-sm leading-7 shadow-soft transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lift"
                >
                  {prompt}
                </button>
              </li>
            ))}
      </ul>
      {data?.cities.length ? (
        <p className="text-xs text-muted-foreground">
          فعلاً اطلاعات این شهرها را دارم: {data.cities.join("، ")}
        </p>
      ) : null}
    </div>
  );
}
