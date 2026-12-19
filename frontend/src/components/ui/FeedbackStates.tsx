"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Inbox,
  Info,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/shared/loading/Skeleton";
import { ProgressLoader } from "@/components/shared/loading/LoadersAndOverlays";

export { Skeleton };

/* --- Progress --- */
export function ProgressBar({
  value,
  indeterminate,
  label,
  detail,
  tone = "accent",
}: {
  value?: number;
  indeterminate?: boolean;
  label?: string;
  detail?: string;
  tone?: "accent" | "positive" | "warning" | "danger";
}) {
  return (
    <ProgressLoader
      value={value}
      indeterminate={indeterminate}
      label={label}
      detail={detail}
      tone={tone}
    />
  );
}

/* --- Breadcrumbs --- */
export function Breadcrumbs({
  items,
}: {
  items: Array<{ label: string; href?: string }>;
}) {
  return (
    <nav aria-label="Breadcrumb" className="flex items-center text-[14px]">
      <ol className="flex flex-wrap items-center gap-1.5 text-[var(--text-secondary)]">
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <li key={`${item.label}-${idx}`} className="flex items-center gap-1.5">
              {idx > 0 && (
                <ChevronRight
                  className="h-3.5 w-3.5 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
              )}
              {isLast || !item.href ? (
                <span
                  aria-current={isLast ? "page" : undefined}
                  className={cn(
                    isLast ? "font-medium text-[var(--text-primary)]" : ""
                  )}
                >
                  {item.label}
                </span>
              ) : (
                <Link
                  href={item.href}
                  className="hover:text-[var(--text-primary)] transition-colors"
                >
                  {item.label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/* --- Empty State --- */
export function EmptyState({
  title,
  description,
  action,
  icon: Icon = Inbox,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[12px] border border-dashed border-[var(--border-primary)] bg-[var(--bg-secondary)] px-6 py-10 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-surface)] text-[var(--text-muted)]">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="mt-3 text-[16px] font-semibold text-[var(--text-primary)]">
        {title}
      </h3>
      <p className="mt-1.5 max-w-md text-[14px] leading-relaxed text-[var(--text-secondary)]">
        {description}
      </p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/* --- Error State --- */
export function ErrorState({
  title,
  message,
  onRetry,
}: {
  title: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-[8px] border border-[var(--status-danger)]/40 bg-[var(--status-danger-bg)] p-4"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle
          className="mt-0.5 h-5 w-5 shrink-0 text-[var(--status-danger)]"
          aria-hidden="true"
        />
        <div>
          <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">
            {title}
          </h3>
          <p className="mt-1 text-[14px] text-[var(--text-secondary)]">
            {message}
          </p>
        </div>
      </div>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Retry Check
        </Button>
      )}
    </div>
  );
}

/* --- Toast System --- */
export type ToastTone = "info" | "success" | "positive" | "warning" | "error" | "danger";

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone: ToastTone;
}

const ToastContext = createContext<{
  pushToast: (t: Omit<ToastItem, "id">) => void;
} | null>(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return ctx;
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = React.useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  React.useEffect(() => {
    const activeTimers = timersRef.current;
    return () => {
      for (const timer of activeTimers) {
        clearTimeout(timer);
      }
      activeTimers.clear();
    };
  }, []);

  const pushToast = useCallback((toast: Omit<ToastItem, "id">) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    const timer = setTimeout(() => {
      timersRef.current.delete(timer);
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
    timersRef.current.add(timer);
  }, []);

  const dismiss = (id: string) =>
    setToasts((prev) => prev.filter((item) => item.id !== id));

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-24 right-4 sm:right-6 z-[var(--z-toast)] flex w-[calc(100vw-32px)] max-w-sm flex-col gap-2"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className="flex items-start justify-between gap-3 rounded-[12px] border border-[var(--border-primary)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-elevated)]"
          >
            <div className="flex items-start gap-2.5">
              {t.tone === "success" || t.tone === "positive" ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-positive)]" />
              ) : t.tone === "error" || t.tone === "danger" ? (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-danger)]" />
              ) : t.tone === "warning" ? (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-warning)]" />
              ) : (
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary-text)]" />
              )}
              <div>
                <p className="text-[14px] font-semibold text-[var(--text-primary)]">
                  {t.title}
                </p>
                {t.description && (
                  <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
                    {t.description}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="Dismiss notification"
              className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
