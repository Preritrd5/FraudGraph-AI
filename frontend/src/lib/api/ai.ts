import { apiFetch } from "@/lib/api/client";
import { getPublicConfig } from "@/lib/env";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type {
  AiConversationDetailDTO,
  AiConversationSummaryDTO,
  AiStatusDTO,
  AiStreamCallbacks,
  AiSuggestedQuestionDTO,
  AssistantContextInput,
} from "@/types/ai";

export const aiApi = {
  getStatus: () => apiFetch<AiStatusDTO>("/api/v1/ai/status"),

  getSuggestions: (contextType = "general") =>
    apiFetch<AiSuggestedQuestionDTO[]>(
      `/api/v1/ai/suggestions?context_type=${encodeURIComponent(contextType)}`
    ),

  listConversations: (search?: string) => {
    const q = search?.trim() ? `?search=${encodeURIComponent(search.trim())}` : "";
    return apiFetch<AiConversationSummaryDTO[]>(`/api/v1/ai/conversations${q}`);
  },

  createConversation: (payload: { title?: string; context?: AssistantContextInput | null }) =>
    apiFetch<AiConversationSummaryDTO>("/api/v1/ai/conversations", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getConversation: (conversationId: string) =>
    apiFetch<AiConversationDetailDTO>(`/api/v1/ai/conversations/${conversationId}`),

  updateConversation: (
    conversationId: string,
    payload: {
      title?: string;
      context?: AssistantContextInput | null;
      clear_context?: boolean;
      archived?: boolean;
    }
  ) =>
    apiFetch<AiConversationSummaryDTO>(`/api/v1/ai/conversations/${conversationId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteConversation: (conversationId: string) =>
    apiFetch<{ deleted: boolean; conversation_id: string }>(
      `/api/v1/ai/conversations/${conversationId}`,
      { method: "DELETE" }
    ),

  cancelStream: (requestId: string) =>
    apiFetch<{ cancelled: boolean; request_id: string }>(
      `/api/v1/ai/streams/${requestId}/cancel`,
      { method: "POST" }
    ),

  async streamChat(
    payload: {
      conversation_id?: string | null;
      message: string;
      request_id?: string;
      context?: AssistantContextInput | null;
      regenerate_message_id?: string | null;
    },
    callbacks: AiStreamCallbacks,
    signal?: AbortSignal
  ): Promise<void> {
    const { apiUrl } = getPublicConfig();
    const supabase = getSupabaseBrowserClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();

    const headers = new Headers();
    headers.set("Content-Type", "application/json");
    headers.set("Accept", "text/event-stream");
    if (session?.access_token) {
      headers.set("Authorization", `Bearer ${session.access_token}`);
    }

    const res = await fetch(`${apiUrl.replace(/\/$/, "")}/api/v1/ai/chat/stream`, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      cache: "no-store",
      signal,
    });

    if (!res.ok || !res.body) {
      let msg = `Request failed (${res.status})`;
      let code = `HTTP_${res.status}`;
      try {
        const err = await res.json();
        if (err?.error) {
          code = err.error.code || code;
          msg = err.error.message || msg;
        } else if (err?.detail) {
          msg = String(err.detail);
        }
      } catch {
        // Fallback generic HTTP error
      }
      callbacks.onError?.({ code, message: msg });
      return;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";

    const dispatchBlock = (rawBlock: string) => {
      const trimmed = rawBlock.trim();
      if (!trimmed) return;
      let eventName = "message";
      const dataParts: string[] = [];
      for (const line of trimmed.split(/\r?\n/)) {
        if (line.startsWith("event:")) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          dataParts.push(line.slice(5).trim());
        }
      }
      if (dataParts.length === 0) return;
      try {
        const parsed = JSON.parse(dataParts.join("\n"));
        if (eventName === "meta") callbacks.onMeta?.(parsed);
        else if (eventName === "status") callbacks.onStatus?.(parsed);
        else if (eventName === "delta") callbacks.onDelta?.(String(parsed.text ?? ""));
        else if (eventName === "done") callbacks.onDone?.(parsed);
        else if (eventName === "cancelled") callbacks.onCancelled?.(parsed);
        else if (eventName === "error") callbacks.onError?.(parsed);
      } catch {
        // Ignore malformed incremental SSE chunk cleanly
      }
    };

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let sepIdx = buffer.indexOf("\n\n");
        while (sepIdx !== -1) {
          const block = buffer.slice(0, sepIdx);
          buffer = buffer.slice(sepIdx + 2);
          dispatchBlock(block);
          sepIdx = buffer.indexOf("\n\n");
        }
      }
      if (buffer.trim()) {
        dispatchBlock(buffer);
      }
    } finally {
      try {
        reader.releaseLock();
      } catch {
        // Safe cleanup
      }
    }
  },
};
