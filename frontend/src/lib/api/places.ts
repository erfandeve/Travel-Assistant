import { api } from "./client";
import type {
  Category,
  City,
  Paginated,
  PlaceCard,
  PlaceDetail,
  PlaceFilters,
  Province,
  SavedItem,
  Tag,
} from "./types";

export const placesApi = {
  list: (filters: PlaceFilters = {}) =>
    api<Paginated<PlaceCard>>("/places/", { query: { ...filters } }),
  detail: (slug: string) => api<PlaceDetail>(`/places/${encodeURIComponent(slug)}/`),
  provinces: () => api<Province[]>("/provinces/"),
  cities: (params: { province?: string; has_places?: boolean } = {}) =>
    api<City[]>("/cities/", { query: params }),
  categories: () => api<Category[]>("/categories/"),
  tags: () => api<Tag[]>("/tags/"),
};

export const savedApi = {
  list: (kind?: SavedItem["kind"]) => api<Paginated<SavedItem>>("/saved/", { query: { kind } }),
  savePlace: (placeId: string) =>
    api<SavedItem>("/saved/", { method: "POST", body: { kind: "place", place_id: placeId } }),
  saveItinerary: (itinerary: Record<string, unknown>, sourceMessageId?: string) =>
    api<SavedItem>("/saved/", {
      method: "POST",
      body: { kind: "itinerary", itinerary, source_message_id: sourceMessageId ?? "" },
    }),
  remove: (id: string) => api<void>(`/saved/${id}/`, { method: "DELETE" }),
};
