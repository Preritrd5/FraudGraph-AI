"use client";

import React from "react";
import { cn } from "@/lib/utils";

export function Skeleton({
  className,
  style,
}: {
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      aria-hidden="true"
      style={style}
      className={cn(
        "rounded-[8px] fg-skeleton-shimmer",
        className
      )}
    />
  );
}

export function SkeletonCard({
  lines = 2,
  showAction = true,
  className,
}: {
  lines?: number;
  showAction?: boolean;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "rounded-[12px] border border-[var(--border-primary)] bg-[var(--bg-surface)] p-5 space-y-3",
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <Skeleton className="h-4 w-32" />
        {showAction && <Skeleton className="h-4 w-14" />}
      </div>
      <Skeleton className="h-8 w-28" />
      {Array.from({ length: lines }).map((_, idx) => (
        <Skeleton
          key={idx}
          className={cn("h-3.5", idx === lines - 1 ? "w-4/5" : "w-full")}
        />
      ))}
    </div>
  );
}

export function SkeletonTable({
  rows = 6,
  columns = 6,
  showHeader = true,
  className,
}: {
  rows?: number;
  columns?: number;
  showHeader?: boolean;
  className?: string;
}) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading tabular financial records"
      className={cn(
        "w-full overflow-hidden rounded-[12px] border border-[var(--border-primary)] bg-[var(--bg-surface)]",
        className
      )}
    >
      {showHeader && (
        <div className="grid gap-4 border-b border-[var(--border-primary)] bg-[var(--bg-secondary)] px-4 py-3.5"
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: columns }).map((_, cIdx) => (
            <Skeleton key={cIdx} className="h-3.5 w-3/4" />
          ))}
        </div>
      )}
      <div className="divide-y divide-[var(--border-subtle)]">
        {Array.from({ length: rows }).map((_, rIdx) => (
          <div
            key={rIdx}
            className="grid items-center gap-4 px-4 py-3.5 min-h-[52px]"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: columns }).map((_, cIdx) => (
              <Skeleton
                key={cIdx}
                className={cn(
                  "h-4",
                  cIdx === 0 ? "w-5/6" : cIdx === columns - 1 ? "w-1/2 ml-auto" : "w-2/3"
                )}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

const BAR_HEIGHTS = [54, 78, 42, 86, 62, 71, 48];

export function SkeletonChart({
  variant = "bar",
  height = 290,
  className,
}: {
  variant?: "bar" | "line" | "distribution" | "matrix";
  height?: number;
  className?: string;
}) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading chart visualization"
      style={{ height }}
      className={cn(
        "w-full rounded-[10px] border border-[var(--border-canvas)] bg-[var(--bg-secondary)] p-4 flex flex-col justify-between",
        className
      )}
    >
      {/* Legend skeleton strip */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-3 w-24" />
        </div>
        <Skeleton className="h-3 w-16" />
      </div>

      {/* Chart body area */}
      {variant === "matrix" ? (
        <div className="grid grid-cols-2 gap-3 flex-1 py-4">
          <Skeleton className="h-full w-full rounded-[8px]" />
          <Skeleton className="h-full w-full rounded-[8px]" />
          <Skeleton className="h-full w-full rounded-[8px]" />
          <Skeleton className="h-full w-full rounded-[8px]" />
        </div>
      ) : variant === "line" ? (
        <div className="flex-1 flex flex-col justify-end gap-3 pt-4 pb-2">
          <Skeleton className="h-3 w-full opacity-40" />
          <Skeleton className="h-16 w-full rounded-[10px]" />
          <Skeleton className="h-3 w-full opacity-40" />
        </div>
      ) : (
        <div className="flex-1 flex items-end gap-3 pt-6 pb-2 px-2 border-l border-b border-[var(--border-subtle)]">
          {(variant === "distribution" ? [72, 85, 28, 44, 16] : BAR_HEIGHTS).map(
            (pct, i) => (
              <Skeleton
                key={i}
                className="flex-1 rounded-t-[6px] rounded-b-none"
                style={{ height: `${pct}%` }}
              />
            )
          )}
        </div>
      )}

      {/* X-axis tick labels */}
      <div className="flex items-center justify-between gap-2 pt-2">
        {Array.from({ length: 5 }).map((_, idx) => (
          <Skeleton key={idx} className="h-2.5 w-12" />
        ))}
      </div>
    </div>
  );
}

export function SkeletonList({
  items = 4,
  className,
}: {
  items?: number;
  className?: string;
}) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading list items"
      className={cn("space-y-2.5", className)}
    >
      {Array.from({ length: items }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-[8px] border border-[var(--border-canvas)] bg-[var(--bg-secondary)] p-3.5 space-y-2"
        >
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-5 w-16 rounded-full" />
          </div>
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3 w-2/3" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonForm({
  fields = 3,
  className,
}: {
  fields?: number;
  className?: string;
}) {
  return (
    <div
      aria-busy="true"
      aria-label="Loading form settings"
      className={cn("space-y-4", className)}
    >
      {Array.from({ length: fields }).map((_, idx) => (
        <div key={idx} className="space-y-1.5">
          <Skeleton className="h-3.5 w-28" />
          <Skeleton className="h-11 w-full rounded-[8px]" />
        </div>
      ))}
      <div className="flex justify-end pt-1">
        <Skeleton className="h-10 w-32 rounded-[8px]" />
      </div>
    </div>
  );
}
