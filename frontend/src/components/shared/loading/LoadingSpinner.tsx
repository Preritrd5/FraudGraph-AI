"use client";

import React from "react";
import { cn } from "@/lib/utils";

export type SpinnerSize = "sm" | "md" | "lg";
export type SpinnerTone = "accent" | "button-fg" | "muted";

const SIZE_MAP: Record<SpinnerSize, { px: number; stroke: number }> = {
  sm: { px: 16, stroke: 2 },
  md: { px: 28, stroke: 2.75 },
  lg: { px: 44, stroke: 3.25 },
};

export function LoadingSpinner({
  size = "md",
  tone = "accent",
  label = "Loading...",
  showLabel = false,
  className,
}: {
  size?: SpinnerSize;
  tone?: SpinnerTone;
  label?: string;
  showLabel?: boolean;
  className?: string;
}) {
  const { px, stroke } = SIZE_MAP[size];
  const r = (px - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const arcLength = circumference * 0.28;

  const trackColor =
    tone === "button-fg" ? "currentColor" : "var(--spinner-track)";
  const trackOpacity = tone === "button-fg" ? 0.24 : 0.9;
  const arcColor =
    tone === "button-fg"
      ? "currentColor"
      : tone === "muted"
      ? "var(--text-muted)"
      : "var(--accent-primary)";

  return (
    <span
      role="status"
      aria-live="polite"
      aria-label={label}
      className={cn("inline-flex items-center gap-2 shrink-0", className)}
    >
      <svg
        width={px}
        height={px}
        viewBox={`0 0 ${px} ${px}`}
        fill="none"
        aria-hidden="true"
        className="fg-spinner shrink-0"
      >
        <circle
          cx={px / 2}
          cy={px / 2}
          r={r}
          stroke={trackColor}
          strokeOpacity={trackOpacity}
          strokeWidth={stroke}
        />
        <circle
          cx={px / 2}
          cy={px / 2}
          r={r}
          stroke={arcColor}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${arcLength} ${circumference}`}
        />
      </svg>
      {showLabel ? (
        <span className="text-[14px] font-medium text-[var(--text-secondary)]">
          {label}
        </span>
      ) : (
        <span className="sr-only">{label}</span>
      )}
    </span>
  );
}
