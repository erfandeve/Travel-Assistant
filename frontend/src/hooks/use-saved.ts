"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useSession } from "@/hooks/use-session";
import { errorMessage } from "@/lib/api/errors";
import { savedApi } from "@/lib/api/places";
import type { Paginated, SavedItem } from "@/lib/api/types";

export const SAVED_PLACES_KEY = ["saved", "place"] as const;

/** Map of placeId → savedItemId for the current user. */
export function useSavedPlaces() {
  const { isAuthenticated } = useSession();
  const query = useQuery({
    queryKey: SAVED_PLACES_KEY,
    queryFn: () => savedApi.list("place"),
    enabled: isAuthenticated,
    staleTime: 60_000,
  });
  const map = new Map<string, string>();
  for (const item of query.data?.results ?? []) {
    if (item.place) map.set(item.place.id, item.id);
  }
  return map;
}

export function useToggleSavedPlace() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ placeId, savedId }: { placeId: string; savedId?: string }) => {
      if (savedId) {
        await savedApi.remove(savedId);
        return null;
      }
      return savedApi.savePlace(placeId);
    },
    onSuccess: (result, { savedId }) => {
      qc.setQueryData<Paginated<SavedItem>>(SAVED_PLACES_KEY, (old) => {
        if (!old) return old;
        const results = savedId
          ? old.results.filter((r) => r.id !== savedId)
          : [result as SavedItem, ...old.results];
        return { ...old, results, count: results.length };
      });
      toast.success(savedId ? "از ذخیره‌شده‌ها حذف شد." : "در ذخیره‌شده‌ها قرار گرفت.");
    },
    onError: (error) => toast.error(errorMessage(error)),
  });
}
