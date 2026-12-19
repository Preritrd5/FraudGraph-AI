"use client";

import React from "react";
import { Network } from "lucide-react";
import { FraudGraphLogo } from "@/components/layout/FraudGraphLogo";
import { LoadingSpinner } from "@/components/shared/loading/LoadingSpinner";
import { EmptyState, ErrorState } from "@/components/ui/FeedbackStates";
import { cn } from "@/lib/utils";

export function PageLoader({
  message = "Loading your workspace...",
  fullScreen = true,
}: {
  message?: string;
  fullScreen?: boolean;
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      className={cn(
        "flex flex-col items-center justify-center gap-4 px-6 text-center bg-[var(--bg-app)] text-[var(--text-primary)]",
        fullScreen ? "min-h-screen w-full" : "min-h-[340px] w-full rounded-[12px]"
      )}
    >
      <FraudGraphLogo />
      <div className="flex items-center gap-3 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-surface)] px-5 py-3">
        <LoadingSpinner size="sm" tone="accent" label={message} />
        <span className="text-[14px] font-medium text-[var(--text-secondary)]">
          {message}
        </span>
      </div>
    </div>
  );
}

export function GraphLoader({
  message = "Building network visualization...",
  overlay = false,
  heightClass = "h-[580px]",
}: {
  message?: string;
  overlay?: boolean;
  heightClass?: string;
}) {
  if (overlay) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none absolute top-4 right-4 z-20 flex items-center gap-2.5 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-surface)]/95 backdrop-blur-sm px-3.5 py-2 shadow-[var(--shadow-elevated)]"
      >
        <LoadingSpinner size="sm" tone="accent" label={message} />
        <span className="text-[13px] font-medium text-[var(--text-primary)]">
          {message}
        </span>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-busy="true"
      className={cn(
        "relative w-full rounded-[12px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] flex flex-col items-center justify-center gap-3 p-6 text-center",
        heightClass
      )}
    >
      <div className="relative flex items-center justify-center">
        <LoadingSpinner size="lg" tone="accent" label={message} />
        <Network
          className="absolute h-5 w-5 text-[var(--accent-primary-text)]"
          aria-hidden="true"
        />
      </div>
      <div className="space-y-1">
        <p className="text-[15px] font-semibold text-[var(--text-primary)]">
          {message}
        </p>
        <p className="text-[13px] text-[var(--text-muted)]">
          Preparing account nodes, weighted edges &amp; cluster geometry
        </p>
      </div>
    </div>
  );
}

export function ProgressLoader({
  value,
  indeterminate = false,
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
  const isIndeterminate = indeterminate || value === undefined || value === null;
  const clamped = isIndeterminate ? 0 : Math.max(0, Math.min(100, value));
  const fillClass =
    tone === "positive"
      ? "bg-[var(--status-positive)]"
      : tone === "warning"
      ? "bg-[var(--status-warning)]"
      : tone === "danger"
      ? "bg-[var(--status-danger)]"
      : "bg-[var(--accent-primary)]";

  return (
    <div className="w-full space-y-1.5">
      {(label || !isIndeterminate) && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[var(--text-secondary)]">
          <span className="font-medium text-[var(--text-primary)]">
            {label ?? "Processing"}
          </span>
          <span className="font-mono text-[12px] tabular-nums text-[var(--text-muted)]">
            {isIndeterminate ? detail || "Running..." : `${clamped}%${detail ? ` · ${detail}` : ""}`}
          </span>
        </div>
      )}
      <div
        role="progressbar"
        aria-valuenow={isIndeterminate ? undefined : clamped}
        aria-valuemin={isIndeterminate ? undefined : 0}
        aria-valuemax={isIndeterminate ? undefined : 100}
        aria-label={label || "Operation progress"}
        className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
      >
        {isIndeterminate ? (
          <div className={cn("h-full rounded-full fg-progress-indeterminate", fillClass)} />
        ) : (
          <div
            className={cn(
              "h-full transition-[width] duration-[var(--motion-standard)]",
              fillClass
            )}
            style={{ width: `${clamped}%` }}
          />
        )}
      </div>
    </div>
  );
}

export function LoadingOverlay({
  visible,
  message = "Updating...",
  children,
}: {
  visible: boolean;
  message?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="relative">
      {children}
      {visible && (
        <div
          role="status"
          aria-live="polite"
          className="absolute inset-0 z-10 flex items-center justify-center rounded-[12px] bg-[var(--bg-overlay)]/65 backdrop-blur-[1px]"
        >
          <div className="flex items-center gap-2.5 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-surface)] px-4 py-2.5 shadow-[var(--shadow-elevated)]">
            <LoadingSpinner size="sm" tone="accent" label={message} />
            <span className="text-[13px] font-medium text-[var(--text-primary)]">
              {message}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

export function RefreshIndicator({
  active,
  label = "Updating...",
  className,
}: {
  active: boolean;
  label?: string;
  className?: string;
}) {
  if (!active) return null;
  return (
    <span
      role="status"
      aria-live="polite"
      className={cn(
        "inline-flex items-center gap-2 rounded-full border border-[var(--border-primary)] bg-[var(--bg-secondary)] px-3 py-1 text-[12px] font-medium text-[var(--text-secondary)]",
        className
      )}
    >
      <LoadingSpinner size="sm" tone="accent" label={label} />
      <span>{label}</span>
    </span>
  );
}

export function InlineLoader({
  label = "Loading...",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <span
      role="status"
      aria-live="polite"
      className={cn("inline-flex items-center gap-2 text-[13px] text-[var(--text-secondary)]", className)}
    >
      <LoadingSpinner size="sm" tone="accent" label={label} />
      <span>{label}</span>
    </span>
  );
}

export function AsyncStateBoundary({
  isLoading,
  isError,
  errorMessage,
  isEmpty,
  loadingFallback,
  emptyTitle = "No records found",
  emptyDescription = "Adjust filters or load dataset records.",
  errorTitle = "Unable to load data",
  onRetry,
  children,
}: {
  isLoading: boolean;
  isError?: boolean;
  errorMessage?: string;
  isEmpty?: boolean;
  loadingFallback: React.ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  errorTitle?: string;
  onRetry?: () => void;
  children: React.ReactNode;
}) {
  if (isLoading) return <>{loadingFallback}</>;
  if (isError) {
    return (
      <ErrorState
        title={errorTitle}
        message={errorMessage || "An unexpected API error occurred."}
        onRetry={onRetry}
      />
    );
  }
  if (isEmpty) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }
  return <>{children}</>;
}
