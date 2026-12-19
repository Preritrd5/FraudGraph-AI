import React from "react";
import { cn } from "@/lib/utils";

export function SurfacePanel({
  className,
  elevated = false,
  children,
  ...props
}: React.HTMLAttributes<HTMLElement> & { elevated?: boolean }) {
  return (
    <section
      className={cn(
        "rounded-[12px] border border-[var(--border-primary)] overflow-hidden",
        elevated ? "bg-[var(--bg-elevated)]" : "bg-[var(--bg-surface)]",
        className
      )}
      {...props}
    >
      {children}
    </section>
  );
}

export function PanelHeader({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 sm:px-6 py-4",
        className
      )}
    >
      {children}
    </div>
  );
}

export function PanelTitle({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <h2
      className={cn(
        "font-heading text-[18px] sm:text-[19px] font-semibold tracking-[-0.015em] leading-[1.3] text-[var(--text-primary)]",
        className
      )}
    >
      {children}
    </h2>
  );
}

export function PanelBody({
  className,
  compact = false,
  children,
}: {
  className?: string;
  compact?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={cn(compact ? "p-4" : "p-5 sm:p-6", className)}>
      {children}
    </div>
  );
}
