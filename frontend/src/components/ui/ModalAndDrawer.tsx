"use client";

import React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;

export function DialogContent({
  title,
  description,
  children,
  className,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-[var(--z-modal-backdrop)] bg-[var(--bg-overlay)]" />
      <DialogPrimitive.Content
        className={cn(
          "fixed left-1/2 top-1/2 z-[var(--z-modal)] flex max-h-[90dvh] w-[calc(100vw-24px)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col rounded-[12px] border border-[var(--border-primary)] bg-[var(--bg-surface)] p-5 sm:p-6 shadow-[var(--shadow-elevated)]",
          className
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-3 shrink-0">
          <div className="min-w-0">
            <DialogPrimitive.Title className="font-heading text-[18px] font-semibold leading-[1.3] text-[var(--text-primary)]">
              {title}
            </DialogPrimitive.Title>
            {description && (
              <DialogPrimitive.Description className="mt-1 text-[14px] text-[var(--text-secondary)]">
                {description}
              </DialogPrimitive.Description>
            )}
          </div>
          <DialogPrimitive.Close
            aria-label="Close dialog"
            className="rounded-[8px] p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </DialogPrimitive.Close>
        </div>
        <div className="mt-4 overflow-y-auto">{children}</div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

export function DrawerContent({
  title,
  description,
  children,
  side = "right",
  className,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  side?: "right" | "left";
  className?: string;
}) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-[var(--z-modal-backdrop)] bg-[var(--bg-overlay)]" />
      <DialogPrimitive.Content
        className={cn(
          "fixed top-0 bottom-0 z-[var(--z-modal)] flex w-full max-w-[440px] flex-col border-[var(--border-primary)] bg-[var(--bg-surface)] p-4 sm:p-6 shadow-[var(--shadow-elevated)]",
          side === "right" ? "right-0 border-l" : "left-0 border-r",
          className
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-3 shrink-0">
          <div className="min-w-0">
            <DialogPrimitive.Title className="font-heading text-[18px] font-semibold leading-[1.3] text-[var(--text-primary)]">
              {title}
            </DialogPrimitive.Title>
            {description && (
              <DialogPrimitive.Description className="mt-1 text-[14px] text-[var(--text-secondary)]">
                {description}
              </DialogPrimitive.Description>
            )}
          </div>
          <DialogPrimitive.Close
            aria-label="Close panel"
            className="rounded-[8px] p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </DialogPrimitive.Close>
        </div>
        <div className="mt-4 flex-1 overflow-y-auto">{children}</div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
