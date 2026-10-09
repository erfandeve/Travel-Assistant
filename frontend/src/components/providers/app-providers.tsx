"use client";

import { ThemeProvider } from "next-themes";
import type { ReactNode } from "react";

import { DirectionProvider } from "@/components/ui/direction";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";

import { QueryProvider } from "./query-provider";

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <DirectionProvider dir="rtl">
        <QueryProvider>
          <TooltipProvider delayDuration={300}>
            {children}
            <Toaster position="top-center" dir="rtl" richColors closeButton />
          </TooltipProvider>
        </QueryProvider>
      </DirectionProvider>
    </ThemeProvider>
  );
}
