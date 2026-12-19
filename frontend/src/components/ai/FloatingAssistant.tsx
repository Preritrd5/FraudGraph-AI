"use client";

import React, { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Maximize2, Minus, Plus, Sparkles, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useAssistant } from "@/components/ai/AssistantProvider";
import { AssistantConversationView } from "@/components/ai/AssistantConversationView";
import { useTheme } from "@/components/providers/AppProviders";

const HIDDEN_PREFIXES = [
  "/ai-assistant",
  "/login",
  "/register",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/auth",
];

export function FloatingAssistant() {
  const pathname = usePathname() || "/";
  const router = useRouter();
  const { user, authLoading, reducedMotion } = useTheme();
  const {
    floatingOpen,
    setFloatingOpen,
    toggleFloatingOpen,
    fullscreenBlocked,
    startNewChat,
    isStreaming,
  } = useAssistant();

  useEffect(() => {
    if (!floatingOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFloatingOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [floatingOpen, setFloatingOpen]);

  const isHiddenRoute =
    pathname === "/" ||
    HIDDEN_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  if (authLoading || !user || isHiddenRoute || fullscreenBlocked) {
    return null;
  }

  const handleExpandWorkspace = () => {
    setFloatingOpen(false);
    router.push("/ai-assistant");
  };

  return (
    <>
      <AnimatePresence>
        {floatingOpen && (
          <motion.section
            id="floating-ai-panel"
            role="dialog"
            aria-label="FraudGraph Assistant"
            initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 12, scale: 0.98 }}
            animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: reducedMotion ? 0.01 : 0.22 }}
            className="fixed z-[var(--z-header)] bottom-[96px] right-6 w-[min(440px,calc(100vw-32px))] h-[min(600px,calc(100dvh-132px))] max-md:inset-3 max-md:bottom-[88px] max-md:w-auto max-md:h-auto max-md:max-h-[calc(100dvh-104px)] flex flex-col rounded-[18px] border border-[var(--border-primary)] bg-[var(--bg-surface)] shadow-[var(--shadow-elevated)] overflow-hidden"
          >
            {/* Panel Header */}
            <div className="shrink-0 flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-header)] px-4 py-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]">
                  <Sparkles className="h-[18px] w-[18px]" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 className="font-heading text-[17px] font-semibold leading-[1.2] text-[var(--text-primary)] truncate">
                    FraudGraph Assistant
                  </h2>
                  <p className="text-[12px] text-[var(--text-muted)] truncate">
                    Financial Intelligence Copilot
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={startNewChat}
                  disabled={isStreaming}
                  title="New Chat"
                  aria-label="New Chat"
                  className="inline-flex h-8 items-center gap-1 rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] px-2.5 text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--nav-hover-bg)] cursor-pointer disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">New</span>
                </button>
                <button
                  type="button"
                  onClick={handleExpandWorkspace}
                  title="Open full AI Assistant workspace"
                  aria-label="Expand to full AI Assistant workspace"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[var(--text-secondary)] hover:bg-[var(--nav-hover-bg)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <Maximize2 className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setFloatingOpen(false)}
                  title="Minimize assistant"
                  aria-label="Minimize assistant panel"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[var(--text-secondary)] hover:bg-[var(--nav-hover-bg)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Shared Conversation Engine */}
            <div className="flex-1 min-h-0">
              <AssistantConversationView
                compact
                onNavigateFromLink={() => setFloatingOpen(false)}
              />
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Approved Option 1 — Sparkles Circular Floating Launcher (60 x 60px) */}
      <button
        type="button"
        data-testid="floating-ai-launcher"
        onClick={toggleFloatingOpen}
        aria-expanded={floatingOpen}
        aria-controls="floating-ai-panel"
        title="Ask FraudGraph AI"
        aria-label={floatingOpen ? "Close FraudGraph AI Assistant" : "Ask FraudGraph AI"}
        className="fixed bottom-6 right-6 z-[var(--z-header)] inline-flex h-[60px] w-[60px] items-center justify-center rounded-full bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] hover:bg-[var(--accent-primary-hover)] shadow-[var(--shadow-elevated)] transition-[transform,background-color,box-shadow] duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
      >
        {floatingOpen ? (
          <X className="h-7 w-7 transition-transform duration-200" aria-hidden="true" />
        ) : (
          <Sparkles className="h-7 w-7 transition-transform duration-200" aria-hidden="true" />
        )}
      </button>
    </>
  );
}
