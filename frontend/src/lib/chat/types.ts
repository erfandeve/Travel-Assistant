import type { MenuItem, MenuSection, PlaceCard, PlaceDetail } from "@/lib/api/types";

// --- Blocks (mirror backend apps/chat/ai/hydrate.py) ----------------------------------

export interface PlaceListItem {
  rank: number;
  reason: string;
  place: PlaceCard;
  highlight_item: MenuItem | null;
}

export interface PlaceListBlock {
  type: "place_list";
  title: string;
  items: PlaceListItem[];
}

export interface PlaceDetailBlock {
  type: "place_detail";
  place: PlaceDetail;
}

export interface MenuBlock {
  type: "menu";
  place: { id: string; slug: string; name: string };
  sections: MenuSection[];
}

export type ItineraryKind =
  | "breakfast"
  | "lunch"
  | "dinner"
  | "cafe"
  | "activity"
  | "pool"
  | "sightseeing"
  | "shopping"
  | "rest"
  | "travel"
  | "other";

export interface ItineraryItem {
  time: string;
  end_time: string | null;
  kind: ItineraryKind;
  title: string;
  note: string;
  place: PlaceCard | null;
  menu_items: { id: string; name: string; price: number }[];
  activities: {
    id: string;
    name: string;
    price: number;
    price_unit: string;
    duration_minutes: number | null;
  }[];
  estimated_cost: number;
  cost_source: "menu" | "activities" | "average" | "free";
  budget_bucket: "food" | "fun" | "other";
  warnings: string[];
}

export interface ItineraryDay {
  day_number: number;
  title: string;
  items: ItineraryItem[];
  day_total: number;
}

export interface BudgetSummary {
  total_cost: number;
  by_category: { food: number; fun: number; other: number };
  total_budget: number | null;
  remaining: number | null;
  over_budget: boolean;
  split: { food_pct: number; fun_pct: number };
  targets: { food: number; fun: number } | null;
}

export interface ItineraryBlock {
  type: "itinerary";
  title: string;
  city: { name: string; slug: string | null };
  days_count: number;
  party_size: number;
  days: ItineraryDay[];
  budget: BudgetSummary;
}

export interface NoticeBlock {
  type: "notice";
  level: "info" | "warning";
  message: string;
}

export type ChatBlock =
  PlaceListBlock | PlaceDetailBlock | MenuBlock | ItineraryBlock | NoticeBlock;

// --- Messages & conversations ---------------------------------------------------------

export type MessageStatus = "complete" | "streaming" | "stopped" | "error";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  blocks: ChatBlock[];
  suggestions: string[];
  status: MessageStatus;
  error_code?: string;
  created_at: string;
  /** Client-only: live progress text while tools run. */
  statusLabel?: string;
  /** Client-only: Persian error text for failed turns. */
  errorMessage?: string;
  /** Client-only: true until the server assigns a real id. */
  pending?: boolean;
}

export interface Conversation {
  id: string;
  title: string;
  is_pinned: boolean;
  message_count: number;
  created_at: string;
  updated_at: string;
  last_message_at: string | null;
}

export interface ConversationDetail extends Conversation {
  messages: ChatMessage[];
}

// --- SSE events ------------------------------------------------------------------------

export type StreamEvent =
  | {
      event: "meta";
      data: {
        conversation_id: string;
        title: string;
        user_message_id: string;
        assistant_message_id: string;
      };
    }
  | { event: "status"; data: { stage: "tool" | "thinking"; tool?: string; label: string } }
  | { event: "delta"; data: { text: string } }
  | { event: "block"; data: { index: number; block: ChatBlock } }
  | { event: "suggestions"; data: { items: string[] } }
  | { event: "done"; data: { status: "complete" | "stopped"; message_id: string } }
  | { event: "error"; data: { code: string; message: string; retry_after?: number | null } };
