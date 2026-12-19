"use client";

import React from "react";
import { AlertOctagon, AlertTriangle, Info, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import type { RiskTier } from "@/types/platform";

const TIER_STYLES: Record<
  RiskTier,
  {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    classes: string;
  }
> = {
  Low: {
    label: "Low",
    icon: ShieldCheck,
    classes:
      "bg-[var(--status-positive-bg)] text-[var(--status-positive)] border-[var(--status-positive)]/35",
  },
  Medium: {
    label: "Medium",
    icon: Info,
    classes:
      "bg-[var(--status-warning-bg)] text-[var(--status-warning)] border-[var(--status-warning)]/35",
  },
  High: {
    label: "High",
    icon: AlertTriangle,
    classes:
      "bg-[var(--status-high-bg)] text-[var(--status-high)] border-[var(--status-high)]/35",
  },
  Critical: {
    label: "Critical",
    icon: AlertOctagon,
    classes:
      "bg-[var(--status-danger-bg)] text-[var(--status-danger)] border-[var(--status-danger)]/40",
  },
};

export function riskTierFromNumeric(score: number | null | undefined): RiskTier {
  const val = score ?? 0;
  if (val >= 85) return "Critical";
  if (val >= 70) return "High";
  if (val >= 40) return "Medium";
  return "Low";
}

export function RiskIndicator({
  tier,
  score,
  compact = false,
}: {
  tier?: RiskTier | string | null;
  score?: number | null;
  compact?: boolean;
}) {
  const resolved: RiskTier =
    tier && (tier === "Low" || tier === "Medium" || tier === "High" || tier === "Critical")
      ? tier
      : riskTierFromNumeric(score);
  const cfg = TIER_STYLES[resolved];
  const Icon = cfg.icon;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-medium whitespace-nowrap",
        cfg.classes
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{cfg.label}</span>
      {!compact && score !== undefined && score !== null && (
        <span className="font-mono tabular-nums opacity-85">({score.toFixed(1)})</span>
      )}
    </span>
  );
}
