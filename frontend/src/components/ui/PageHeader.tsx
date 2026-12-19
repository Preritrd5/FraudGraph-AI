import React from "react";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between mb-7",
        className
      )}
    >
      <div className="min-w-0 space-y-1.5">
        <h1 className="font-heading text-[28px] sm:text-[32px] font-bold tracking-[-0.02em] leading-[1.2] text-[var(--text-primary)]">
          {title}
        </h1>
        {description && (
          <p className="max-w-[700px] text-[14px] font-normal leading-[1.5] text-[var(--text-secondary)]">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
}
