import React from "react";
import { cn } from "@/lib/utils";

export function FraudGraphLogo({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("inline-flex items-center gap-2", className)}>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 32 32"
        fill="none"
        className="h-8 w-8 shrink-0"
        aria-hidden="true"
      >
        <rect
          x="1"
          y="1"
          width="30"
          height="30"
          rx="7"
          fill="var(--bg-secondary)"
          stroke="var(--border-primary)"
          strokeWidth="1"
        />
        <polygon
          points="16,4.8 25.2,10.1 25.2,21.9 16,27.2 6.8,21.9 6.8,10.1"
          stroke="var(--border-interactive)"
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
        <line
          x1="11.4"
          y1="12.6"
          x2="16"
          y2="17"
          stroke="var(--text-muted)"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <line
          x1="20.6"
          y1="12.6"
          x2="16"
          y2="17"
          stroke="var(--accent-primary)"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <line
          x1="16"
          y1="17"
          x2="16"
          y2="22.8"
          stroke="var(--text-muted)"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <circle cx="11.4" cy="12.4" r="2.1" fill="var(--text-secondary)" />
        <circle cx="20.6" cy="12.4" r="2.2" fill="var(--accent-primary)" />
        <circle cx="16" cy="22.8" r="1.9" fill="var(--text-secondary)" />
        <circle
          cx="16"
          cy="17"
          r="2.7"
          fill="var(--accent-primary)"
          stroke="var(--bg-surface)"
          strokeWidth="1"
        />
      </svg>
      {!compact && (
        <div className="flex items-center gap-1.5 leading-none">
          <span className="font-heading text-[16px] font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            FraudGraph
          </span>
          <span className="rounded-[6px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent-primary-text)]">
            AI
          </span>
        </div>
      )}
    </div>
  );
}
