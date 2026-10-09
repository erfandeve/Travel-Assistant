import { api } from "@/lib/api/client";
import type { Paginated } from "@/lib/api/types";

import type { Conversation, ConversationDetail } from "./types";

export const chatKeys = {
  conversations: (q = "") => ["conversations", q] as const,
  allConversations: ["conversations"] as const,
  conversation: (id: string) => ["conversation", id] as const,
  suggestions: ["chat-suggestions"] as const,
};

export const chatApi = {
  list: (q = "") =>
    api<Paginated<Conversation>>("/chat/conversations/", { query: { q, page_size: 100 } }),
  get: (id: string) => api<ConversationDetail>(`/chat/conversations/${id}/`),
  update: (id: string, body: Partial<Pick<Conversation, "title" | "is_pinned">>) =>
    api<Conversation>(`/chat/conversations/${id}/`, { method: "PATCH", body }),
  remove: (id: string) => api<void>(`/chat/conversations/${id}/`, { method: "DELETE" }),
  suggestions: () => api<{ prompts: string[]; cities: string[] }>("/chat/suggestions/"),
};
