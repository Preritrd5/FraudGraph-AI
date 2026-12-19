"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname } from "next/navigation";
import { useTheme } from "@/components/providers/AppProviders";
import { aiApi } from "@/lib/api/ai";
import type {
  AiConversationSummaryDTO,
  AiMessageDTO,
  AiStatusDTO,
  AiSuggestedQuestionDTO,
  AssistantContextInput,
} from "@/types/ai";

function deriveRouteContext(pathname: string): AssistantContextInput {
  if (pathname.startsWith("/transactions/replay")) {
    return { context_type: "replay", label: "Transaction Replay", route: "/transactions/replay" };
  }
  if (pathname.startsWith("/transactions")) {
    return { context_type: "transactions", label: "Transaction Monitor", route: "/transactions" };
  }
  if (pathname.startsWith("/graph")) {
    return { context_type: "graph", label: "Graph Intelligence", route: "/graph" };
  }
  if (pathname.startsWith("/accounts")) {
    return { context_type: "accounts", label: "Account Intelligence", route: "/accounts" };
  }
  if (pathname.startsWith("/alerts")) {
    return { context_type: "alerts", label: "Fraud Alerts Queue", route: "/alerts" };
  }
  if (pathname.startsWith("/explainability")) {
    return { context_type: "explainability", label: "Explainable AI", route: "/explainability" };
  }
  if (pathname.startsWith("/investigations")) {
    return { context_type: "investigations", label: "Investigation Cases", route: "/investigations" };
  }
  if (pathname.startsWith("/reports")) {
    return { context_type: "reports", label: "Investigation Reports", route: "/reports" };
  }
  if (pathname.startsWith("/datasets")) {
    return { context_type: "datasets", label: "Dataset Management", route: "/datasets" };
  }
  if (pathname.startsWith("/ml-lab")) {
    return { context_type: "ml_lab", label: "ML Laboratory", route: "/ml-lab" };
  }
  if (pathname.startsWith("/evaluation")) {
    return { context_type: "evaluation", label: "Model Evaluation", route: "/evaluation" };
  }
  if (pathname.startsWith("/dashboard")) {
    return { context_type: "dashboard", label: "Intelligence Dashboard", route: "/dashboard" };
  }
  return { context_type: "general", label: "General Workspace", route: pathname || "/dashboard" };
}

function makeClientUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const DEFAULT_SUGGESTIONS: Record<string, AiSuggestedQuestionDTO[]> = {
  dashboard: [
    { label: "Summarize dashboard", prompt: "Summarize the current dashboard metrics, dataset scope, and active One-Class SVM model.", context_type: "dashboard" },
    { label: "Flagged percentage", prompt: "What percentage of analyzed transactions were flagged and how are high-risk accounts broken down?", context_type: "dashboard" },
    { label: "Explain One-Class SVM", prompt: "Explain how One-Class SVM detects anomalies in FraudGraph AI without fraud labels during training.", context_type: "dashboard" },
  ],
  transaction: [
    { label: "Summarize transaction", prompt: "Summarize this selected transaction, its risk indicators, and observed features.", context_type: "transaction" },
    { label: "Explain score & evidence", prompt: "Explain why this transaction received its anomaly score and list the supporting evidence.", context_type: "transaction" },
  ],
  explainability: [
    { label: "Break down 3-layer XAI", prompt: "Explain the statistical Z-score deviations, perturbation sensitivity, and graph evidence for this transaction.", context_type: "explainability" },
    { label: "Limitations & review", prompt: "What are the limitations of this anomaly explanation and what should an analyst verify next?", context_type: "explainability" },
  ],
  graph: [
    { label: "Summarize account network", prompt: "Summarize the current financial network topology, cluster statistics, and key hub relationships.", context_type: "graph" },
    { label: "Interpret network indicators", prompt: "What do the observed graph metrics and community structures indicate for further review?", context_type: "graph" },
  ],
  case: [
    { label: "Summarize case evidence", prompt: "Summarize the case overview, linked evidence items, and recent investigator notes.", context_type: "case" },
    { label: "Draft investigation summary", prompt: "Draft a structured investigation summary requiring analyst verification based strictly on this case's evidence.", context_type: "case" },
  ],
  evaluation: [
    { label: "Compare evaluated models", prompt: "Compare One-Class SVM feature-tier ablations against Isolation Forest and Local Outlier Factor on held-out test metrics.", context_type: "evaluation" },
    { label: "Explain PR & Recall", prompt: "Explain how precision, recall, and Average Precision behave under extreme positive class imbalance.", context_type: "evaluation" },
  ],
  general: [
    { label: "Summarize dashboard", prompt: "Summarize the current FraudGraph AI dashboard metrics, dataset scope, and open alerts.", context_type: "general" },
    { label: "Explain One-Class SVM", prompt: "Explain One-Class SVM anomaly detection and why an anomaly score is not proof of fraud.", context_type: "general" },
    { label: "Compare models", prompt: "Compare One-Class SVM vs Isolation Forest and Local Outlier Factor on held-out evaluation metrics.", context_type: "general" },
    { label: "Explore graph analytics", prompt: "Summarize how FraudGraph AI analyzes multi-hop financial networks and clusters.", context_type: "general" },
  ],
};

interface AssistantContextValue {
  floatingOpen: boolean;
  setFloatingOpen: (open: boolean) => void;
  toggleFloatingOpen: () => void;
  fullscreenBlocked: boolean;
  setFullscreenBlocked: (blocked: boolean) => void;

  aiStatus: AiStatusDTO | null;
  conversations: AiConversationSummaryDTO[];
  loadingHistory: boolean;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  refreshConversations: (search?: string) => Promise<void>;

  activeConversationId: string | null;
  activeConversation: AiConversationSummaryDTO | null;
  messages: AiMessageDTO[];
  loadingConversation: boolean;

  draft: string;
  setDraft: (text: string) => void;

  activeContext: AssistantContextInput | null;
  setManualContext: (ctx: AssistantContextInput | null) => void;
  clearActiveContext: () => void;
  registerEntityContext: (ctx: AssistantContextInput | null) => void;

  isStreaming: boolean;
  streamStatusLabel: string | null;
  errorState: { code: string; message: string; retryPrompt?: string } | null;
  clearError: () => void;
  suggestions: AiSuggestedQuestionDTO[];

  startNewChat: () => void;
  selectConversation: (conversationId: string) => Promise<void>;
  renameConversation: (conversationId: string, title: string) => Promise<void>;
  deleteConversation: (conversationId: string) => Promise<void>;
  sendMessage: (overridePrompt?: string) => Promise<void>;
  regenerateResponse: (assistantMessageId: string) => Promise<void>;
  stopGeneration: () => Promise<void>;
}

const AssistantCtx = createContext<AssistantContextValue | null>(null);

export function useAssistant(): AssistantContextValue {
  const ctx = useContext(AssistantCtx);
  if (!ctx) {
    throw new Error("useAssistant must be used within AssistantProvider");
  }
  return ctx;
}

export function useAssistantPageContext(context: AssistantContextInput | null) {
  const { registerEntityContext } = useAssistant();
  const ctype = context?.context_type ?? null;
  const cid = context?.context_id ?? null;
  const label = context?.label ?? null;
  const route = context?.route ?? null;

  useEffect(() => {
    if (!ctype) {
      registerEntityContext(null);
      return;
    }
    registerEntityContext({
      context_type: ctype,
      context_id: cid,
      label,
      route,
    });
    return () => {
      registerEntityContext(null);
    };
  }, [ctype, cid, label, route, registerEntityContext]);
}

export function AssistantProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/";
  const { user } = useTheme();

  const [floatingOpen, setFloatingOpen] = useState(false);
  const [fullscreenBlocked, setFullscreenBlocked] = useState(false);
  const [aiStatus, setAiStatus] = useState<AiStatusDTO | null>(null);
  const [conversations, setConversations] = useState<AiConversationSummaryDTO[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [activeConversation, setActiveConversation] = useState<AiConversationSummaryDTO | null>(null);
  const [messages, setMessages] = useState<AiMessageDTO[]>([]);
  const [loadingConversation, setLoadingConversation] = useState(false);

  const [draft, setDraft] = useState("");
  const [entityContext, setEntityContext] = useState<AssistantContextInput | null>(null);
  const [manualOverride, setManualOverride] = useState<{ forPath: string; ctx: AssistantContextInput } | null>(null);
  const [dismissedPath, setDismissedPath] = useState<string | null>(null);

  const [isStreaming, setIsStreaming] = useState(false);
  const [streamStatusLabel, setStreamStatusLabel] = useState<string | null>(null);
  const [errorState, setErrorState] = useState<{ code: string; message: string; retryPrompt?: string } | null>(null);

  const inFlightRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const activeRequestIdRef = useRef<string | null>(null);
  const searchQueryRef = useRef(searchQuery);
  const skipInitialSearchRef = useRef(true);
  useEffect(() => {
    searchQueryRef.current = searchQuery;
  }, [searchQuery]);
  const [scopedOwnerId, setScopedOwnerId] = useState<string | null>(null);

  const routeDefaultContext = useMemo(() => deriveRouteContext(pathname), [pathname]);

  const activeContext = useMemo<AssistantContextInput | null>(() => {
    if (dismissedPath === pathname) return null;
    if (manualOverride && (manualOverride.forPath === pathname || pathname === "/ai-assistant")) {
      return manualOverride.ctx;
    }
    if (entityContext) return entityContext;
    return routeDefaultContext;
  }, [dismissedPath, pathname, manualOverride, entityContext, routeDefaultContext]);

  const setManualContext = useCallback(
    (ctx: AssistantContextInput | null) => {
      if (ctx === null) {
        setDismissedPath(pathname);
        setManualOverride(null);
      } else {
        setDismissedPath(null);
        setManualOverride({ forPath: pathname, ctx });
      }
    },
    [pathname]
  );

  const clearActiveContext = useCallback(() => {
    setDismissedPath(pathname);
    setManualOverride(null);
  }, [pathname]);

  const registerEntityContext = useCallback((ctx: AssistantContextInput | null) => {
    setEntityContext(ctx);
    if (ctx) {
      setDismissedPath(null);
    }
  }, []);

  const refreshConversations = useCallback(
    async (search?: string) => {
      if (!user) return;
      setLoadingHistory(true);
      try {
        const list = await aiApi.listConversations(search ?? searchQueryRef.current);
        setConversations(list);
      } catch {
        // Non-fatal history refresh failure
      } finally {
        setLoadingHistory(false);
      }
    },
    [user]
  );

  // Sync status + conversations asynchronously when authenticated user connects or changes
  useEffect(() => {
    const uid = user?.id ?? null;
    if (!uid) {
      skipInitialSearchRef.current = true;
      abortControllerRef.current?.abort();
      inFlightRef.current = false;
      activeRequestIdRef.current = null;
      return;
    }

    skipInitialSearchRef.current = true;
    let cancelled = false;
    void Promise.all([aiApi.getStatus().catch(() => null), aiApi.listConversations("").catch(() => [])]).then(
      ([statusRes, convList]) => {
        if (cancelled) return;
        setScopedOwnerId((prev) => {
          if (prev !== uid) {
            setActiveConversationId(null);
            setActiveConversation(null);
            setMessages([]);
            setDraft("");
            setErrorState(null);
          }
          return uid;
        });
        if (statusRes) setAiStatus(statusRes);
        setConversations(convList);
      }
    );

    return () => {
      cancelled = true;
    };
  }, [user]);

  // Debounced conversation history search (skip initial blank query already loaded above)
  useEffect(() => {
    if (!user) return;
    if (skipInitialSearchRef.current && searchQuery === "") {
      skipInitialSearchRef.current = false;
      return;
    }
    skipInitialSearchRef.current = false;
    const t = setTimeout(() => {
      void refreshConversations(searchQuery);
    }, 240);
    return () => clearTimeout(t);
  }, [searchQuery, user, refreshConversations]);

  const toggleFloatingOpen = useCallback(() => {
    setFloatingOpen((prev) => !prev);
  }, []);

  const clearError = useCallback(() => setErrorState(null), []);

  const startNewChat = useCallback(() => {
    if (isStreaming) return;
    setActiveConversationId(null);
    setActiveConversation(null);
    setMessages([]);
    setErrorState(null);
    setDismissedPath(null);
    setManualOverride(null);
  }, [isStreaming]);

  const selectConversation = useCallback(async (conversationId: string) => {
    if (!conversationId) return;
    setLoadingConversation(true);
    setErrorState(null);
    try {
      const detail = await aiApi.getConversation(conversationId);
      setActiveConversationId(detail.conversation.id);
      setActiveConversation(detail.conversation);
      setMessages(detail.messages);
    } catch (err) {
      setErrorState({
        code: "LOAD_FAILED",
        message: err instanceof Error ? err.message : "Failed to load conversation history.",
      });
    } finally {
      setLoadingConversation(false);
    }
  }, []);

  const renameConversation = useCallback(
    async (conversationId: string, title: string) => {
      const clean = title.trim();
      if (!clean) return;
      const updated = await aiApi.updateConversation(conversationId, { title: clean });
      setConversations((prev) => prev.map((c) => (c.id === conversationId ? updated : c)));
      if (activeConversationId === conversationId) {
        setActiveConversation(updated);
      }
    },
    [activeConversationId]
  );

  const deleteConversation = useCallback(
    async (conversationId: string) => {
      await aiApi.deleteConversation(conversationId);
      setConversations((prev) => prev.filter((c) => c.id !== conversationId));
      if (activeConversationId === conversationId) {
        setActiveConversationId(null);
        setActiveConversation(null);
        setMessages([]);
      }
    },
    [activeConversationId]
  );

  const stopGeneration = useCallback(async () => {
    const reqId = activeRequestIdRef.current;
    abortControllerRef.current?.abort();
    if (reqId) {
      try {
        await aiApi.cancelStream(reqId);
      } catch {
        // Ignore cancellation network error cleanly
      }
    }
    setIsStreaming(false);
    setStreamStatusLabel(null);
    inFlightRef.current = false;
    activeRequestIdRef.current = null;
    setMessages((prev) =>
      prev.map((m) =>
        m.generation_status === "streaming"
          ? {
              ...m,
              generation_status: "cancelled",
              content: m.content.trim()
                ? `${m.content.trim()}\n\n*[Generation stopped before completion.]*`
                : "*[Generation stopped before response text was received.]*",
            }
          : m
      )
    );
  }, []);

  const runStream = useCallback(
    async ({
      promptText,
      regenerateMsgId,
    }: {
      promptText: string;
      regenerateMsgId?: string | null;
    }) => {
      const trimmed = promptText.trim();
      if (!trimmed || inFlightRef.current || !user) return;

      inFlightRef.current = true;
      setIsStreaming(true);
      setErrorState(null);
      setStreamStatusLabel("Retrieving application context...");

      const reqId = makeClientUuid();
      activeRequestIdRef.current = reqId;
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const tempAssistantId = `temp-a-${reqId}`;
      const tempUserId = `temp-u-${reqId}`;
      const nowIso = new Date().toISOString();

      if (regenerateMsgId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === regenerateMsgId
              ? { ...m, content: "", generation_status: "streaming", error_message: null, error_code: null }
              : m
          )
        );
      } else {
        const optimisticUser: AiMessageDTO = {
          id: tempUserId,
          conversation_id: activeConversationId ?? "pending",
          role: "user",
          content: trimmed,
          context_metadata: activeContext ? { ...activeContext } : {},
          verified_evidence_references: [],
          tool_calls_summary: [],
          generation_status: "completed",
          created_at: nowIso,
          updated_at: nowIso,
        };
        const optimisticAssistant: AiMessageDTO = {
          id: tempAssistantId,
          conversation_id: activeConversationId ?? "pending",
          role: "assistant",
          content: "",
          context_metadata: {},
          verified_evidence_references: [],
          tool_calls_summary: [],
          generation_status: "streaming",
          created_at: nowIso,
          updated_at: nowIso,
        };
        setMessages((prev) => [...prev, optimisticUser, optimisticAssistant]);
      }

      let serverAssistantId = regenerateMsgId || tempAssistantId;
      let resolvedConvId = activeConversationId;

      try {
        await aiApi.streamChat(
          {
            conversation_id: activeConversationId,
            message: trimmed,
            request_id: reqId,
            context: activeContext,
            regenerate_message_id: regenerateMsgId ?? null,
          },
          {
            onMeta: (meta) => {
              resolvedConvId = meta.conversation_id;
              serverAssistantId = meta.assistant_message_id;
              setActiveConversationId(meta.conversation_id);
              setMessages((prev) =>
                prev.map((m) => {
                  if (!regenerateMsgId && m.id === tempUserId && meta.user_message) {
                    return meta.user_message;
                  }
                  if (m.id === tempAssistantId || m.id === regenerateMsgId) {
                    return {
                      ...m,
                      id: meta.assistant_message_id,
                      conversation_id: meta.conversation_id,
                      model_identifier: meta.model ?? m.model_identifier,
                    };
                  }
                  return m;
                })
              );
              if (meta.conversation_title) {
                setActiveConversation((prev) =>
                  prev && prev.id === meta.conversation_id
                    ? { ...prev, title: meta.conversation_title! }
                    : {
                        id: meta.conversation_id,
                        title: meta.conversation_title!,
                        last_message_at: nowIso,
                        created_at: nowIso,
                        updated_at: nowIso,
                        message_count: prev?.message_count ?? 2,
                      }
                );
              }
            },
            onStatus: (st) => {
              setStreamStatusLabel(st.label || "Generating response...");
            },
            onDelta: (deltaText) => {
              setStreamStatusLabel("Generating response...");
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === serverAssistantId || m.id === tempAssistantId
                    ? { ...m, content: `${m.content}${deltaText}` }
                    : m
                )
              );
            },
            onDone: (done) => {
              resolvedConvId = done.conversation_id;
              setActiveConversationId(done.conversation_id);
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === serverAssistantId || m.id === tempAssistantId || m.id === done.assistant_message.id
                    ? done.assistant_message
                    : m
                )
              );
            },
            onCancelled: (cancelledPayload) => {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === serverAssistantId ||
                  m.id === tempAssistantId ||
                  m.id === cancelledPayload.assistant_message.id
                    ? cancelledPayload.assistant_message
                    : m
                )
              );
            },
            onError: (err) => {
              setErrorState({
                code: err.code,
                message: err.message,
                retryPrompt: regenerateMsgId ? undefined : trimmed,
              });
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === serverAssistantId || m.id === tempAssistantId
                    ? {
                        ...m,
                        generation_status: "failed",
                        error_code: err.code,
                        error_message: err.message,
                      }
                    : m
                )
              );
            },
          },
          controller.signal
        );
      } catch (err) {
        if (!(err instanceof DOMException && err.name === "AbortError")) {
          const msg = err instanceof Error ? err.message : "Failed connecting to Gemini Assistant.";
          setErrorState({
            code: "STREAM_CONNECTION_ERROR",
            message: msg,
            retryPrompt: regenerateMsgId ? undefined : trimmed,
          });
          setMessages((prev) =>
            prev.map((m) =>
              m.id === serverAssistantId || m.id === tempAssistantId
                ? { ...m, generation_status: "failed", error_message: msg }
                : m
            )
          );
        }
      } finally {
        inFlightRef.current = false;
        activeRequestIdRef.current = null;
        abortControllerRef.current = null;
        setIsStreaming(false);
        setStreamStatusLabel(null);
        if (resolvedConvId) {
          void refreshConversations();
        }
      }
    },
    [user, activeConversationId, activeContext, refreshConversations]
  );

  const sendMessage = useCallback(
    async (overridePrompt?: string) => {
      const text = (overridePrompt ?? draft).trim();
      if (!text || inFlightRef.current) return;
      if (!overridePrompt) {
        setDraft("");
      }
      await runStream({ promptText: text });
    },
    [draft, runStream]
  );

  const regenerateResponse = useCallback(
    async (assistantMessageId: string) => {
      if (inFlightRef.current) return;
      await runStream({ promptText: "Regenerate response", regenerateMsgId: assistantMessageId });
    },
    [runStream]
  );

  const suggestions = useMemo(() => {
    const key = activeContext?.context_type ?? "general";
    return (
      DEFAULT_SUGGESTIONS[key] ??
      DEFAULT_SUGGESTIONS[key.replace(/s$/, "")] ??
      DEFAULT_SUGGESTIONS.general
    );
  }, [activeContext]);

  const sessionAligned = Boolean(user && (scopedOwnerId === null || scopedOwnerId === user.id));

  const value = useMemo<AssistantContextValue>(
    () => ({
      floatingOpen: sessionAligned ? floatingOpen : false,
      setFloatingOpen,
      toggleFloatingOpen,
      fullscreenBlocked,
      setFullscreenBlocked,
      aiStatus: sessionAligned ? aiStatus : null,
      conversations: sessionAligned ? conversations : [],
      loadingHistory,
      searchQuery,
      setSearchQuery,
      refreshConversations,
      activeConversationId: sessionAligned ? activeConversationId : null,
      activeConversation: sessionAligned ? activeConversation : null,
      messages: sessionAligned ? messages : [],
      loadingConversation,
      draft: sessionAligned ? draft : "",
      setDraft,
      activeContext,
      setManualContext,
      clearActiveContext,
      registerEntityContext,
      isStreaming,
      streamStatusLabel,
      errorState,
      clearError,
      suggestions,
      startNewChat,
      selectConversation,
      renameConversation,
      deleteConversation,
      sendMessage,
      regenerateResponse,
      stopGeneration,
    }),
    [
      sessionAligned,
      floatingOpen,
      toggleFloatingOpen,
      fullscreenBlocked,
      aiStatus,
      conversations,
      loadingHistory,
      searchQuery,
      refreshConversations,
      activeConversationId,
      activeConversation,
      messages,
      loadingConversation,
      draft,
      activeContext,
      setManualContext,
      clearActiveContext,
      registerEntityContext,
      isStreaming,
      streamStatusLabel,
      errorState,
      clearError,
      suggestions,
      startNewChat,
      selectConversation,
      renameConversation,
      deleteConversation,
      sendMessage,
      regenerateResponse,
      stopGeneration,
    ]
  );

  return <AssistantCtx.Provider value={value}>{children}</AssistantCtx.Provider>;
}
