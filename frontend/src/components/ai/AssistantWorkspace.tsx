"use client";

import React, { useState } from "react";
import {
  Check,
  History,
  MessageSquarePlus,
  Pencil,
  Trash2,
  X,
} from "lucide-react";
import { useAssistant } from "@/components/ai/AssistantProvider";
import { AssistantConversationView } from "@/components/ai/AssistantConversationView";
import { SkeletonList } from "@/components/shared/loading";
import { Button } from "@/components/ui/Button";
import { SearchInput } from "@/components/ui/Input";
import { Dialog, DialogContent, DrawerContent } from "@/components/ui/ModalAndDrawer";
import { cn } from "@/lib/utils";
import type { AiConversationSummaryDTO } from "@/types/ai";

export function AssistantWorkspace() {
  const {
    conversations,
    loadingHistory,
    searchQuery,
    setSearchQuery,
    activeConversationId,
    activeConversation,
    isStreaming,
    startNewChat,
    selectConversation,
    renameConversation,
    deleteConversation,
  } = useAssistant();

  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<AiConversationSummaryDTO | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleSaveRename = async (convId: string) => {
    const clean = editingTitle.trim();
    if (!clean) {
      setEditingId(null);
      return;
    }
    try {
      await renameConversation(convId, clean);
    } finally {
      setEditingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await deleteConversation(deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const renderHistorySidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full min-h-0">
      <div className="shrink-0 p-4 border-b border-[var(--border-subtle)] space-y-3">
        <Button
          type="button"
          variant="primary"
          size="md"
          disabled={isStreaming}
          onClick={() => {
            startNewChat();
            if (isMobile) setMobileHistoryOpen(false);
          }}
          className="w-full"
        >
          <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
          <span>New Chat</span>
        </Button>

        <SearchInput
          value={searchQuery}
          loading={loadingHistory && Boolean(searchQuery.trim())}
          onClear={() => setSearchQuery("")}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search conversations..."
          aria-label="Search conversation history"
        />
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-1.5">
        {loadingHistory && conversations.length === 0 ? (
          <SkeletonList items={4} />
        ) : conversations.length === 0 ? (
          <p className="px-3 py-6 text-center text-[14px] text-[var(--text-muted)]">
            {searchQuery.trim()
              ? "No conversations match your search."
              : "No saved conversations yet. Start a chat to save history."}
          </p>
        ) : (
          conversations.map((conv) => {
            const isSelected = conv.id === activeConversationId;
            const isEditing = editingId === conv.id;

            return (
              <div
                key={conv.id}
                className={cn(
                  "group rounded-[10px] border px-3 py-2.5 transition-colors",
                  isSelected
                    ? "border-[var(--accent-primary)] bg-[var(--bg-selected)]"
                    : "border-[var(--border-primary)] bg-[var(--bg-surface)] hover:bg-[var(--nav-hover-bg)]"
                )}
              >
                {isEditing ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleSaveRename(conv.id);
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      autoFocus
                      maxLength={200}
                      value={editingTitle}
                      onChange={(e) => setEditingTitle(e.target.value)}
                      aria-label="Edit conversation title"
                      className="h-8 flex-1 min-w-0 rounded-[6px] border border-[var(--border-interactive)] bg-[var(--bg-secondary)] px-2 text-[14px] text-[var(--text-primary)] focus:outline-none"
                    />
                    <button
                      type="submit"
                      aria-label="Save title"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      aria-label="Cancel rename"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] text-[var(--text-muted)] hover:bg-[var(--bg-secondary)] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </form>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        void selectConversation(conv.id);
                        if (isMobile) setMobileHistoryOpen(false);
                      }}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <p
                        className={cn(
                          "text-[14px] font-medium leading-[1.35] truncate",
                          isSelected ? "text-[var(--nav-active-fg)]" : "text-[var(--text-primary)]"
                        )}
                      >
                        {conv.title}
                      </p>
                      {conv.last_message_preview && (
                        <p className="mt-1 text-[13px] text-[var(--text-muted)] truncate">
                          {conv.last_message_preview}
                        </p>
                      )}
                    </button>

                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(conv.id);
                          setEditingTitle(conv.title);
                        }}
                        aria-label={`Rename ${conv.title}`}
                        title="Rename conversation"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--text-muted)] hover:bg-[var(--bg-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(conv)}
                        aria-label={`Delete ${conv.title}`}
                        title="Delete conversation"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-[var(--text-muted)] hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div className="rounded-[16px] border border-[var(--border-primary)] bg-[var(--bg-surface)] overflow-hidden h-[calc(100dvh-230px)] min-h-[560px] flex flex-col lg:grid lg:grid-cols-12">
      {/* Left Region: Conversation Management (Desktop) */}
      <div
        role="region"
        aria-label="Conversation History"
        className="hidden lg:flex lg:col-span-4 xl:col-span-3 flex-col min-h-0 border-r border-[var(--border-primary)] bg-[var(--bg-secondary)]"
      >
        {renderHistorySidebarContent(false)}
      </div>

      {/* Right Region: Active AI Conversation */}
      <section
        aria-label="Active AI Conversation"
        className="lg:col-span-8 xl:col-span-9 flex flex-col flex-1 min-h-0"
      >
        <div className="shrink-0 flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 sm:px-5 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setMobileHistoryOpen(true)}
              className="lg:hidden shrink-0"
              aria-label="Open conversation history"
            >
              <History className="h-4 w-4" aria-hidden="true" />
              <span>History</span>
            </Button>
            <h2 className="font-heading text-[18px] font-semibold text-[var(--text-primary)] truncate">
              {activeConversation?.title || "New Investigation Chat"}
            </h2>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isStreaming}
            onClick={startNewChat}
            className="lg:hidden shrink-0"
          >
            <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
            <span>New</span>
          </Button>
        </div>

        <div className="flex-1 min-h-0">
          <AssistantConversationView compact={false} />
        </div>
      </section>

      {/* Mobile / Tablet Conversation History Drawer */}
      <Dialog open={mobileHistoryOpen} onOpenChange={setMobileHistoryOpen}>
        <DrawerContent
          side="left"
          title="Conversation History"
          description="Select, search, rename, or delete saved AI chats"
          className="w-[min(340px,88vw)] p-0"
        >
          <div className="h-[calc(100dvh-110px)]">{renderHistorySidebarContent(true)}</div>
        </DrawerContent>
      </Dialog>

      {/* Destructive Delete Confirmation Dialog */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent
          title="Delete Conversation?"
          description="This permanently removes the stored conversation and messages from your FraudGraph AI history."
        >
          <div className="space-y-4">
            <p className="text-[14px] text-[var(--text-secondary)]">
              Conversation:{" "}
              <strong className="text-[var(--text-primary)]">{deleteTarget?.title}</strong>
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                size="md"
                loading={deleting}
                onClick={() => void handleConfirmDelete()}
              >
                Delete Conversation
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
