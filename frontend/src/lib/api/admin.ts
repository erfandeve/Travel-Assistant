import type { Role } from "@/config/site";
import type { ChatBlock } from "@/lib/chat/types";

import type { ManagedPlace } from "./business";
import { api } from "./client";
import type { Category, City, Paginated, Province, Tag } from "./types";

export interface DailyPoint {
  date: string;
  user_messages: number;
  conversations: number;
  input_tokens: number;
  output_tokens: number;
  cost_usd: number;
  errors: number;
}

export interface AdminStats {
  users: { total: number; business_owners: number; new_last_7_days: number };
  places: { total: number; approved: number; pending: number; rejected: number; suspended: number };
  chat: {
    conversations_total: number;
    messages_period: number;
    tokens_period: number;
    cost_usd_period: number;
    errors_period: number;
  };
  series: DailyPoint[];
  top_recommended: { id: string; slug: string; name: string; count: number }[];
}

export interface AdminUser {
  id: string;
  email: string | null;
  phone: string | null;
  name: string;
  avatar: string | null;
  role: Role;
  is_active: boolean;
  date_joined: string;
  last_login: string | null;
  place_count: number;
}

export interface AdminConversation {
  id: string;
  title: string;
  user_display: string;
  message_count: number;
  total_tokens: number;
  created_at: string;
  updated_at: string;
}

export interface AdminMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  blocks: ChatBlock[];
  suggestions: string[];
  status: string;
  error_code: string;
  created_at: string;
  intent: Record<string, unknown> | null;
  tool_calls: { name: string; arguments: unknown; result_count: number; error: string | null }[];
  validation_issues: { code: string; [k: string]: unknown }[];
  model: string;
  input_tokens: number;
  cached_tokens: number;
  output_tokens: number;
  reasoning_tokens: number;
  total_tokens: number;
  cost_usd: number | null;
  latency_ms: number | null;
}

export interface AdminConversationDetail extends AdminConversation {
  user_email: string | null;
  user_phone: string | null;
  messages: AdminMessage[];
}

export interface SystemPrompt {
  id: string;
  version: number;
  content: string;
  note: string;
  is_active: boolean;
  created_by_display: string | null;
  created_at: string;
}

export interface SiteSettings {
  ranking_weight_admin: number;
  ranking_weight_user: number;
  ranking_weight_featured: number;
  rating_prior_mean: number;
  rating_prior_weight: number;
  ai_model: string;
  ai_summary_model: string;
  ai_reasoning_effort: string;
  ai_temperature: number | null;
  ai_max_output_tokens: number | null;
  ai_max_tool_rounds: number | null;
  ai_daily_message_limit: number | null;
  effective_ai: {
    model: string;
    summary_model: string;
    reasoning_effort: string | null;
    temperature: number | null;
    max_output_tokens: number;
    max_tool_rounds: number;
    daily_message_limit: number;
    api_key_configured: boolean;
  };
  updated_at: string;
}

export interface ContactMessage {
  id: string;
  name: string;
  contact: string;
  subject: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

type Query = Record<string, string | number | boolean | undefined | null>;

export const adminApi = {
  stats: (days = 14) => api<AdminStats>("/admin/stats/", { query: { days } }),

  places: (query: Query) => api<Paginated<ManagedPlace>>("/manage/places/", { query }),
  approve: (id: string) =>
    api<ManagedPlace>(`/manage/places/${id}/approve/`, { method: "POST", body: {} }),
  reject: (id: string, reason: string) =>
    api<ManagedPlace>(`/manage/places/${id}/reject/`, { method: "POST", body: { reason } }),
  suspend: (id: string, reason: string) =>
    api<ManagedPlace>(`/manage/places/${id}/suspend/`, { method: "POST", body: { reason } }),
  feature: (id: string, is_featured: boolean) =>
    api<ManagedPlace>(`/manage/places/${id}/feature/`, { method: "POST", body: { is_featured } }),
  score: (id: string, admin_score: number) =>
    api<ManagedPlace>(`/manage/places/${id}/score/`, { method: "POST", body: { admin_score } }),
  note: (id: string, admin_note: string) =>
    api<ManagedPlace>(`/manage/places/${id}/`, { method: "PATCH", body: { admin_note } }),

  users: (query: Query) => api<Paginated<AdminUser>>("/admin/users/", { query }),
  updateUser: (id: string, body: Partial<Pick<AdminUser, "role" | "is_active" | "name">>) =>
    api<AdminUser>(`/admin/users/${id}/`, { method: "PATCH", body }),

  categories: () => api<Category[]>("/categories/"),
  saveCategory: (body: Partial<Category>, slug?: string) =>
    slug
      ? api<Category>(`/categories/${slug}/`, { method: "PATCH", body })
      : api<Category>("/categories/", { method: "POST", body }),
  deleteCategory: (slug: string) => api<void>(`/categories/${slug}/`, { method: "DELETE" }),
  saveTag: (body: Partial<Tag>, slug?: string) =>
    slug
      ? api<Tag>(`/tags/${slug}/`, { method: "PATCH", body })
      : api<Tag>("/tags/", { method: "POST", body }),
  deleteTag: (slug: string) => api<void>(`/tags/${slug}/`, { method: "DELETE" }),
  saveProvince: (body: Partial<Province>, slug?: string) =>
    slug
      ? api<Province>(`/provinces/${slug}/`, { method: "PATCH", body })
      : api<Province>("/provinces/", { method: "POST", body }),
  deleteProvince: (slug: string) => api<void>(`/provinces/${slug}/`, { method: "DELETE" }),
  saveCity: (body: Partial<City>, slug?: string) =>
    slug
      ? api<City>(`/cities/${slug}/`, { method: "PATCH", body })
      : api<City>("/cities/", { method: "POST", body }),
  deleteCity: (slug: string) => api<void>(`/cities/${slug}/`, { method: "DELETE" }),

  conversations: (query: Query) =>
    api<Paginated<AdminConversation>>("/admin/conversations/", { query }),
  conversation: (id: string) => api<AdminConversationDetail>(`/admin/conversations/${id}/`),

  settings: () => api<SiteSettings>("/admin/settings/"),
  updateSettings: (body: Partial<SiteSettings>) =>
    api<SiteSettings>("/admin/settings/", {
      method: "PATCH",
      body: body as Record<string, unknown>,
    }),

  prompts: () => api<SystemPrompt[]>("/admin/prompts/"),
  defaultPrompt: () => api<{ content: string }>("/admin/prompts/default/"),
  createPrompt: (content: string, note: string, activate = true) =>
    api<SystemPrompt>("/admin/prompts/", { method: "POST", body: { content, note, activate } }),
  activatePrompt: (id: string) =>
    api<SystemPrompt>(`/admin/prompts/${id}/activate/`, { method: "POST", body: {} }),
  useDefaultPrompt: () => api<void>("/admin/prompts/use-default/", { method: "POST", body: {} }),

  messages: (query: Query) => api<Paginated<ContactMessage>>("/admin/contact-messages/", { query }),
  markMessage: (id: string, is_read: boolean) =>
    api<ContactMessage>(`/admin/contact-messages/${id}/`, { method: "PATCH", body: { is_read } }),
  deleteMessage: (id: string) => api<void>(`/admin/contact-messages/${id}/`, { method: "DELETE" }),
};

/** Public «تماس با ما» form. */
export function sendContactMessage(body: {
  name: string;
  contact: string;
  subject: string;
  message: string;
  website?: string;
}) {
  return api<ContactMessage>("/contact/", { method: "POST", body });
}

export const adminKeys = {
  stats: (days: number) => ["admin", "stats", days] as const,
  places: (q: Query) => ["admin", "places", q] as const,
  allPlaces: ["admin", "places"] as const,
  users: (q: Query) => ["admin", "users", q] as const,
  conversations: (q: Query) => ["admin", "conversations", q] as const,
  conversation: (id: string) => ["admin", "conversation", id] as const,
  settings: ["admin", "settings"] as const,
  prompts: ["admin", "prompts"] as const,
  messages: (q: Query) => ["admin", "messages", q] as const,
  allMessages: ["admin", "messages"] as const,
};
