import React from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ShieldAlert,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type BadgeTone =
  | "neutral"
  | "accent"
  | "positive"
  | "warning"
  | "high"
  | "critical"
  | "info"
  | "unknown"
  | "planned";

interface BadgeProps {
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
  showIcon?: boolean;
}

const toneMap: Record<BadgeTone, string> = {
  neutral:
    "bg-[var(--bg-secondary)] text-[var(--text-secondary)] border-[var(--border-primary)]",
  accent:
    "bg-[var(--bg-selected)] text-[var(--nav-active-fg)] border-[var(--accent-primary)]/30",
  positive:
    "bg-[var(--status-positive-bg)] text-[var(--status-positive)] border-[var(--status-positive)]/35",
  warning:
    "bg-[var(--status-warning-bg)] text-[var(--status-warning)] border-[var(--status-warning)]/35",
  high: "bg-[var(--status-high-bg)] text-[var(--status-high)] border-[var(--status-high)]/35",
  critical:
    "bg-[var(--status-danger-bg)] text-[var(--status-danger)] border-[var(--status-danger)]/40",
  info:
    "bg-[var(--status-info-bg)] text-[var(--status-info)] border-[var(--status-info)]/35",
  unknown:
    "bg-[var(--status-unknown-bg)] text-[var(--status-unknown)] border-[var(--border-primary)]",
  planned:
    "bg-[var(--bg-secondary)] text-[var(--text-muted)] border-[var(--border-subtle)]",
};

function renderToneIcon(tone: BadgeTone) {
  switch (tone) {
    case "positive":
      return <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />;
    case "warning":
      return <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />;
    case "high":
      return <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />;
    case "critical":
      return <ShieldAlert className="h-3 w-3 shrink-0" aria-hidden="true" />;
    case "planned":
      return <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />;
    default:
      return null;
  }
}

export function Badge({
  tone = "neutral",
  children,
  className,
  showIcon = true,
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-medium leading-4 whitespace-nowrap",
        toneMap[tone],
        className
      )}
    >
      {showIcon && renderToneIcon(tone)}
      <span>{children}</span>
    </span>
  );
}
