"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { ApiError, NETWORK_ERROR_MESSAGE, toApiError } from "@/lib/api/errors";
import type { User } from "@/lib/api/types";

export const SESSION_KEY = ["session"] as const;

async function fetchSession(): Promise<User | null> {
  const res = await fetch("/api/auth/session", { credentials: "same-origin", cache: "no-store" });
  if (!res.ok) throw await toApiError(res);
  const body = (await res.json()) as { user: User | null };
  return body.user;
}

export function useSession() {
  const query = useQuery({ queryKey: SESSION_KEY, queryFn: fetchSession, staleTime: 60_000 });
  return {
    user: query.data ?? null,
    isLoading: query.isPending,
    isAuthenticated: Boolean(query.data),
    refetch: query.refetch,
  };
}

async function postAuth(action: "login" | "register", payload: unknown): Promise<User> {
  let res: Response;
  try {
    res = await fetch(`/api/auth/${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new ApiError(0, NETWORK_ERROR_MESSAGE, "network_error");
  }
  if (!res.ok) throw await toApiError(res);
  return ((await res.json()) as { user: User }).user;
}

export interface LoginInput {
  identifier: string;
  password: string;
}

export interface RegisterInput extends LoginInput {
  name?: string;
  role?: "user" | "business_owner";
}

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: LoginInput) => postAuth("login", input),
    onSuccess: (user) => qc.setQueryData(SESSION_KEY, user),
  });
}

export function useRegister() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: RegisterInput) => postAuth("register", input),
    onSuccess: (user) => qc.setQueryData(SESSION_KEY, user),
  });
}

export function useLogout() {
  const qc = useQueryClient();
  const router = useRouter();
  return useMutation({
    mutationFn: () => fetch("/api/auth/logout", { method: "POST" }),
    onSettled: () => {
      qc.clear();
      qc.setQueryData(SESSION_KEY, null);
      router.push("/");
      router.refresh();
    },
  });
}

export function useBecomeBusiness() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      let res: Response;
      try {
        res = await fetch("/api/auth/become-business", { method: "POST" });
      } catch {
        throw new ApiError(0, NETWORK_ERROR_MESSAGE, "network_error");
      }
      if (!res.ok) throw await toApiError(res);
      return ((await res.json()) as { user: User }).user;
    },
    onSuccess: (user) => qc.setQueryData(SESSION_KEY, user),
  });
}
