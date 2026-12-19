"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { useAssistant } from "@/components/ai/AssistantProvider";
import { MarkdownResponse } from "@/components/ai/MarkdownResponse";
import { LoadingSpinner, SkeletonList } from "@/components/shared/loading";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import type { AiContextType, AiMessageDTO } from "@/types/ai";

const CONTEXT_OPTIONS: Array<{ value: AiContextType | "none"; label: string; route?: string }> = [
  { value: "dashboard", label: "Dashboard", route: "/dashboard" },
  { value: "transactions", label: "Transaction Monitor", route: "/transactions" },
  { value: "replay", label: "Transaction Replay", route: "/transactions/replay" },
  { value: "graph", label: "Graph Intelligence", route: "/graph" },
  { value: "accounts", label: "Account Intelligence", route: "/accounts" },
  { value: "alerts", label: "Fraud Alerts", route: "/alerts" },
  { value: "explainability", label: "Explainable AI", route: "/explainability" },
  { value: "investigations", label: "Investigation Cases", route: "/investigations" },
  { value: "reports", label: "Reports", route: "/reports" },
  { value: "datasets", label: "Dataset Management", route: "/datasets" },
  { value: "ml_lab", label: "ML Laboratory", route: "/ml-lab" },
  { value: "evaluation", label: "Model Evaluation", route: "/evaluation" },
  { value: "general", label: "General Assistant", route: "/ai-assistant" },
];

export function AssistantConversationView({
  compact = false,
  onNavigateFromLink,
}: {
  compact?: boolean;
  onNavigateFromLink?: () => void;
}) {
  const {
    messages,
    loadingConversation,
    draft,
    setDraft,
    activeContext,
    setManualContext,
    clearActiveContext,
    isStreaming,
    streamStatusLabel,
    errorState,
    clearError,
    suggestions,
    sendMessage,
    regenerateResponse,
    stopGeneration,
    aiStatus,
  } = useAssistant();

  const scrollRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    nearBottomRef.current = distance <= 90;
  };

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !nearBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, streamStatusLabel]);

  const handleCopy = async (msg: AiMessageDTO) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId((prev) => (prev === msg.id ? null : prev)), 1800);
    } catch {
      // Clipboard fallback unavailable
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!isStreaming && draft.trim()) {
        void sendMessage();
      }
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Page-Aware Context Bar */}
      <div
        className={cn(
          "shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)]",
          compact ? "px-4 py-2.5" : "px-5 py-3"
        )}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[var(--text-muted)] shrink-0">
            Context
          </span>
          {activeContext ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-primary)] bg-[var(--bg-selected)] px-2.5 py-0.5 text-[13px] font-medium text-[var(--nav-active-fg)] max-w-[230px] truncate">
              <span className="truncate">
                {activeContext.label || activeContext.context_type}
              </span>
              <button
                type="button"
                onClick={clearActiveContext}
                aria-label="Remove active analytical context"
                className="rounded-full p-0.5 hover:bg-[var(--bg-surface)] cursor-pointer shrink-0"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </span>
          ) : (
            <span className="text-[13px] text-[var(--text-muted)]">None selected</span>
          )}
        </div>

        <select
          aria-label="Select analytical context"
          value={activeContext?.context_type ?? "none"}
          onChange={(e) => {
            const val = e.target.value;
            if (val === "none") {
              clearActiveContext();
              return;
            }
            const opt = CONTEXT_OPTIONS.find((o) => o.value === val);
            setManualContext({
              context_type: val as AiContextType,
              label: opt?.label ?? val,
              route: opt?.route ?? "/ai-assistant",
            });
          }}
          className="h-8 rounded-[8px] border border-[var(--border-interactive)] bg-[var(--bg-surface)] px-2 text-[13px] text-[var(--text-secondary)] focus:outline-none cursor-pointer"
        >
          <option value="none">No context</option>
          {CONTEXT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* Independent Scrollable Message History */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className={cn(
          "flex-1 min-h-0 overflow-y-auto space-y-4",
          compact ? "p-4" : "p-5 lg:p-6"
        )}
      >
        {loadingConversation ? (
          <SkeletonList items={3} />
        ) : messages.length === 0 ? (
          <div className="flex flex-col items-start justify-center min-h-[220px] py-4 space-y-4">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[var(--bg-selected)] text-[var(--nav-active-fg)] border border-[var(--border-primary)]">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="space-y-1.5 max-w-[560px]">
              <h3
                className={cn(
                  "font-heading font-semibold text-[var(--text-primary)]",
                  compact ? "text-[18px]" : "text-[24px] sm:text-[26px]"
                )}
              >
                Your Financial Intelligence Copilot
              </h3>
              <p className="text-[14px] sm:text-[15px] leading-[1.6] text-[var(--text-secondary)]">
                Ask questions about transactions, networks, anomaly detection, machine
                learning results and investigation evidence.
              </p>
            </div>

            <div className="w-full space-y-2 pt-1">
              <p className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[var(--text-muted)]">
                Suggested Questions
              </p>
              <div className="flex flex-wrap gap-2">
                {suggestions.map((s) => (
                  <button
                    key={s.prompt}
                    type="button"
                    disabled={isStreaming}
                    onClick={() => void sendMessage(s.prompt)}
                    className="rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-surface)] px-3.5 py-2 text-left text-[14px] font-medium text-[var(--text-primary)] hover:bg-[var(--nav-hover-bg)] hover:border-[var(--border-interactive)] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {s.prompt}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === "user";
            const msgStreaming = msg.generation_status === "streaming";
            const msgFailed = msg.generation_status === "failed";
            const msgCancelled = msg.generation_status === "cancelled";

            if (isUser) {
              return (
                <div key={msg.id} className="flex justify-end">
                  <div className="max-w-[86%] rounded-[14px] border border-[var(--border-primary)] bg-[var(--bg-selected)] px-4 py-3 text-[15px] leading-[1.6] text-[var(--text-primary)]">
                    <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={msg.id}
                className="rounded-[14px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Sparkles className="h-4 w-4 text-[var(--accent-primary-text)] shrink-0" aria-hidden="true" />
                    <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                      FraudGraph Assistant
                    </span>
                    {msg.model_identifier && (
                      <span className="font-mono text-[11px] text-[var(--text-muted)] truncate">
                        {msg.model_identifier}
                      </span>
                    )}
                    {msgCancelled && (
                      <span className="rounded-full bg-[var(--status-warning-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--status-warning)]">
                        Stopped
                      </span>
                    )}
                    {msgFailed && (
                      <span className="rounded-full bg-[var(--status-danger-bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--status-danger)]">
                        Error
                      </span>
                    )}
                  </div>

                  {!msgStreaming && msg.content.trim() && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleCopy(msg)}
                        aria-label="Copy response"
                        title="Copy response"
                        className="inline-flex h-8 items-center gap-1 rounded-[6px] px-2 text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        {copiedId === msg.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[var(--status-positive)]" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>

                      {!msg.id.startsWith("temp-") && (
                        <button
                          type="button"
                          disabled={isStreaming}
                          onClick={() => void regenerateResponse(msg.id)}
                          aria-label="Regenerate response"
                          title="Regenerate response"
                          className="inline-flex h-8 items-center gap-1 rounded-[6px] px-2 text-[12px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>Regenerate</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {msgStreaming && streamStatusLabel && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="inline-flex items-center gap-2 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--text-secondary)]"
                  >
                    <LoadingSpinner size="sm" tone="accent" label={streamStatusLabel} />
                    <span>{streamStatusLabel}</span>
                  </div>
                )}

                {msg.content ? (
                  <MarkdownResponse content={msg.content} />
                ) : msgStreaming ? (
                  <p className="text-[14px] text-[var(--text-muted)]">Awaiting response tokens...</p>
                ) : null}

                {msgFailed && msg.error_message && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--status-danger)] bg-[var(--status-danger-bg)] p-3 text-[13px] text-[var(--status-danger)]">
                    <div className="flex items-start gap-2 min-w-0">
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{msg.error_message}</span>
                    </div>
                    {!msg.id.startsWith("temp-") && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void regenerateResponse(msg.id)}
                      >
                        Retry
                      </Button>
                    )}
                  </div>
                )}

                {msg.verified_evidence_references && msg.verified_evidence_references.length > 0 && (
                  <div className="border-t border-[var(--border-subtle)] pt-2.5 space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--text-muted)]">
                      Verified Evidence References
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {msg.verified_evidence_references.map((ev) => (
                        <Link
                          key={`${ev.kind}-${ev.id}`}
                          href={ev.href}
                          onClick={onNavigateFromLink}
                          title={ev.scope ? `${ev.label} (${ev.scope})` : ev.label}
                          className="inline-flex items-center gap-1 rounded-full border border-[var(--border-primary)] bg-[var(--bg-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--accent-primary-text)] hover:bg-[var(--bg-selected)] transition-colors"
                        >
                          <span>{ev.label}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}

        {errorState && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--status-danger)] bg-[var(--status-danger-bg)] p-3 text-[13px] text-[var(--status-danger)]"
          >
            <div className="flex items-start gap-2 min-w-0">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorState.message}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {errorState.retryPrompt && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void sendMessage(errorState.retryPrompt)}
                >
                  Retry
                </Button>
              )}
              <button
                type="button"
                onClick={clearError}
                aria-label="Dismiss error"
                className="rounded p-1 hover:bg-[var(--bg-surface)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Composer & Verification Disclaimer */}
      <div
        className={cn(
          "shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2",
          compact ? "p-3.5" : "px-5 py-4"
        )}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!isStreaming && draft.trim()) {
              void sendMessage();
            }
          }}
          className="flex items-end gap-2.5"
        >
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            rows={compact ? 2 : 2}
            maxLength={aiStatus?.max_input_chars ?? 4000}
            placeholder="Ask FraudGraph AI..."
            aria-label="Ask FraudGraph AI"
            className="flex-1 min-w-0 max-h-[140px] resize-y rounded-[12px] border border-[var(--border-interactive)] bg-[var(--bg-secondary)] px-3.5 py-2.5 text-[15px] leading-[1.45] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
          />

          {isStreaming ? (
            <Button
              type="button"
              variant="danger"
              size="md"
              onClick={() => void stopGeneration()}
              aria-label="Stop generation"
              className="h-11 shrink-0 rounded-[10px] px-4"
            >
              <Square className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>Stop</span>
            </Button>
          ) : (
            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={!draft.trim()}
              aria-label="Send message"
              className="h-11 shrink-0 rounded-[10px] px-4"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              {!compact && <span>Send</span>}
            </Button>
          )}
        </form>

        <div className="flex items-center justify-between gap-2 text-[12px] text-[var(--text-muted)]">
          <span>AI-generated insights require analyst verification.</span>
          {aiStatus?.model && (
            <span className="hidden sm:inline font-mono text-[11px]">{aiStatus.model}</span>
          )}
        </div>
      </div>
    </div>
  );
}
