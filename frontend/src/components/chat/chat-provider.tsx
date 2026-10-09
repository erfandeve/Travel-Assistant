"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type ReactNode,
} from "react";

import { ApiError, NETWORK_ERROR_MESSAGE, errorMessage, toApiError } from "@/lib/api/errors";
import { chatApi, chatKeys } from "@/lib/chat/api";
import { readEventStream } from "@/lib/chat/sse";
import type { ChatMessage, StreamEvent } from "@/lib/chat/types";

// --- State --------------------------------------------------------------------------------

interface ChatState {
  conversationId: string | null;
  messages: ChatMessage[];
  isStreaming: boolean;
  isLoading: boolean;
  loadError: string | null;
}

type Action =
  | { type: "reset" }
  | { type: "loading"; conversationId: string }
  | { type: "loaded"; conversationId: string; messages: ChatMessage[] }
  | { type: "load_failed"; message: string }
  | { type: "start"; user?: ChatMessage; assistant: ChatMessage; removeId?: string }
  | { type: "event"; assistantId: string; event: StreamEvent }
  | { type: "fail"; assistantId: string; message: string; code: string }
  | { type: "finish"; assistantId: string; status: "complete" | "stopped" }
  | { type: "remove"; ids: string[] };

const initialState: ChatState = {
  conversationId: null,
  messages: [],
  isStreaming: false,
  isLoading: false,
  loadError: null,
};

const ERROR_TEXT: Record<string, string> = {
  interrupted: "این پاسخ کامل نشد؛ ارتباط وسط کار قطع شد.",
  ai_unavailable: "سرویس هوش مصنوعی در دسترس نبود.",
  ai_busy: "سرویس هوش مصنوعی شلوغ بود.",
  ai_unreachable: "ارتباط با سرویس هوش مصنوعی برقرار نشد.",
  ai_timeout: "پاسخ بیش از حد طول کشید.",
  ai_too_long: "پاسخ از سقف مجاز طولانی‌تر شد.",
};

/** Messages from history are never live: an unfinished one was interrupted. */
function fromHistory(message: ChatMessage): ChatMessage {
  const status = message.status === "streaming" ? "error" : message.status;
  const code = message.status === "streaming" ? "interrupted" : message.error_code;
  return {
    ...message,
    status,
    error_code: code,
    errorMessage:
      status === "error"
        ? (code && ERROR_TEXT[code]) || "دستیار در ساخت این پاسخ به مشکل خورد."
        : undefined,
  };
}

function patchMessage(
  messages: ChatMessage[],
  id: string,
  patch: (m: ChatMessage) => Partial<ChatMessage>,
): ChatMessage[] {
  return messages.map((m) => (m.id === id ? { ...m, ...patch(m) } : m));
}

function reducer(state: ChatState, action: Action): ChatState {
  switch (action.type) {
    case "reset":
      return initialState;
    case "loading":
      return { ...initialState, conversationId: action.conversationId, isLoading: true };
    case "loaded":
      if (state.conversationId !== action.conversationId) return state;
      return {
        ...state,
        messages: action.messages.map(fromHistory),
        isLoading: false,
        loadError: null,
      };
    case "load_failed":
      return { ...state, isLoading: false, loadError: action.message };
    case "start": {
      const kept = action.removeId
        ? state.messages.filter((m) => m.id !== action.removeId)
        : state.messages;
      return {
        ...state,
        isStreaming: true,
        messages: [...kept, ...(action.user ? [action.user] : []), action.assistant],
      };
    }
    case "remove":
      return { ...state, messages: state.messages.filter((m) => !action.ids.includes(m.id)) };
    case "fail":
      return {
        ...state,
        isStreaming: false,
        messages: patchMessage(state.messages, action.assistantId, () => ({
          status: "error",
          errorMessage: action.message,
          error_code: action.code,
          statusLabel: undefined,
        })),
      };
    case "finish":
      return {
        ...state,
        isStreaming: false,
        messages: patchMessage(state.messages, action.assistantId, () => ({
          status: action.status,
          statusLabel: undefined,
        })),
      };
    case "event":
      return applyEvent(state, action.assistantId, action.event);
  }
}

function applyEvent(state: ChatState, assistantId: string, ev: StreamEvent): ChatState {
  switch (ev.event) {
    case "meta": {
      const { conversation_id, user_message_id, assistant_message_id } = ev.data;
      // Swap temporary ids for the server's ids (needed for regenerate).
      const messages = state.messages.map((m) => {
        if (m.id === assistantId) return { ...m, id: assistant_message_id, pending: false };
        if (m.pending && m.role === "user") return { ...m, id: user_message_id, pending: false };
        return m;
      });
      return { ...state, conversationId: conversation_id, messages };
    }
    case "status":
      return {
        ...state,
        messages: patchMessage(state.messages, assistantId, () => ({ statusLabel: ev.data.label })),
      };
    case "delta":
      return {
        ...state,
        messages: patchMessage(state.messages, assistantId, (m) => ({
          content: m.content + ev.data.text,
          statusLabel: undefined,
        })),
      };
    case "block":
      return {
        ...state,
        messages: patchMessage(state.messages, assistantId, (m) => ({
          blocks: [...m.blocks, ev.data.block],
        })),
      };
    case "suggestions":
      return {
        ...state,
        messages: patchMessage(state.messages, assistantId, () => ({
          suggestions: ev.data.items,
        })),
      };
    default:
      return state;
  }
}

// --- Context ------------------------------------------------------------------------------

interface ChatContextValue extends ChatState {
  send: (content: string) => Promise<void>;
  regenerate: (assistantId: string) => Promise<void>;
  retry: (assistantId: string) => Promise<void>;
  stop: () => void;
  openConversation: (id: string) => void;
  newChat: () => void;
}

const ChatContext = createContext<ChatContextValue | null>(null);

export function useChat() {
  const value = use(ChatContext);
  if (!value) throw new Error("useChat must be used inside <ChatProvider>");
  return value;
}

let tempCounter = 0;
const tempId = (prefix: string) => `${prefix}-${Date.now()}-${++tempCounter}`;

function newMessage(role: ChatMessage["role"], content = ""): ChatMessage {
  return {
    id: tempId(role),
    role,
    content,
    blocks: [],
    suggestions: [],
    status: role === "assistant" ? "streaming" : "complete",
    created_at: new Date().toISOString(),
    pending: true,
  };
}

export function ChatProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const queryClient = useQueryClient();
  const router = useRouter();
  const abortRef = useRef<AbortController | null>(null);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const refreshSidebar = useCallback(
    () => queryClient.invalidateQueries({ queryKey: chatKeys.allConversations }),
    [queryClient],
  );

  const runStream = useCallback(
    async (body: Record<string, unknown>, assistantId: string) => {
      const controller = new AbortController();
      abortRef.current = controller;
      let currentId = assistantId;
      let finished = false;
      try {
        const res = await fetch("/api/backend/chat/stream", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
        if (!res.ok || !res.body) {
          const error = await toApiError(res);
          if (error.status === 401) {
            router.push(`/login?next=${encodeURIComponent(window.location.pathname)}`);
          }
          dispatch({ type: "fail", assistantId, message: error.message, code: error.code });
          return;
        }
        for await (const ev of readEventStream(res.body)) {
          dispatch({ type: "event", assistantId: currentId, event: ev });
          if (ev.event === "meta") {
            currentId = ev.data.assistant_message_id;
            const path = `/chat/${ev.data.conversation_id}`;
            if (window.location.pathname !== path) window.history.replaceState(null, "", path);
            refreshSidebar();
          } else if (ev.event === "done") {
            finished = true;
            dispatch({ type: "finish", assistantId: currentId, status: ev.data.status });
          } else if (ev.event === "error") {
            finished = true;
            dispatch({
              type: "fail",
              assistantId: currentId,
              message: ev.data.message,
              code: ev.data.code,
            });
          }
        }
        if (!finished) {
          dispatch({
            type: "fail",
            assistantId: currentId,
            code: "stream_interrupted",
            message: "ارتباط وسط پاسخ قطع شد. دوباره تلاش کنید.",
          });
        }
      } catch (error) {
        if (controller.signal.aborted) {
          dispatch({ type: "finish", assistantId: currentId, status: "stopped" });
        } else {
          const message = error instanceof ApiError ? errorMessage(error) : NETWORK_ERROR_MESSAGE;
          dispatch({ type: "fail", assistantId: currentId, message, code: "network_error" });
        }
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
        refreshSidebar();
      }
    },
    [refreshSidebar, router],
  );

  const send = useCallback(
    async (content: string) => {
      const text = content.trim();
      if (!text || stateRef.current.isStreaming) return;
      const user = newMessage("user", text);
      const assistant = newMessage("assistant");
      dispatch({ type: "start", user, assistant });
      await runStream(
        { content: text, conversation_id: stateRef.current.conversationId },
        assistant.id,
      );
    },
    [runStream],
  );

  const regenerate = useCallback(
    async (assistantId: string) => {
      const { conversationId, isStreaming } = stateRef.current;
      if (!conversationId || isStreaming) return;
      const assistant = newMessage("assistant");
      dispatch({ type: "start", assistant, removeId: assistantId });
      await runStream(
        { conversation_id: conversationId, regenerate_message_id: assistantId },
        assistant.id,
      );
    },
    [runStream],
  );

  /** Retry a failed turn: regenerate if the server saved it, otherwise resend the text. */
  const retry = useCallback(
    async (assistantId: string) => {
      const { messages } = stateRef.current;
      const index = messages.findIndex((m) => m.id === assistantId);
      const failed = messages[index];
      if (!failed) return;
      if (!failed.pending) return regenerate(assistantId);
      const previousUser = messages
        .slice(0, index)
        .reverse()
        .find((m) => m.role === "user");
      dispatch({ type: "remove", ids: [assistantId, ...(previousUser ? [previousUser.id] : [])] });
      if (previousUser) await send(previousUser.content);
    },
    [regenerate, send],
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);

  const openConversation = useCallback(
    (id: string) => {
      if (stateRef.current.conversationId === id) return;
      abortRef.current?.abort();
      dispatch({ type: "loading", conversationId: id });
      queryClient
        .fetchQuery({
          queryKey: chatKeys.conversation(id),
          queryFn: () => chatApi.get(id),
          staleTime: 0,
        })
        .then((detail) =>
          dispatch({ type: "loaded", conversationId: id, messages: detail.messages }),
        )
        .catch((error) => dispatch({ type: "load_failed", message: errorMessage(error) }));
    },
    [queryClient],
  );

  const newChat = useCallback(() => {
    abortRef.current?.abort();
    dispatch({ type: "reset" });
  }, []);

  useEffect(() => () => abortRef.current?.abort(), []);

  const value = useMemo<ChatContextValue>(
    () => ({ ...state, send, regenerate, retry, stop, openConversation, newChat }),
    [state, send, regenerate, retry, stop, openConversation, newChat],
  );

  return <ChatContext value={value}>{children}</ChatContext>;
}
