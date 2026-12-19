"use client";

import React from "react";
import { CommandCenterShell } from "@/components/layout/CommandCenterShell";
import {
  GraphLoader,
  SkeletonCard,
  SkeletonChart,
  SkeletonForm,
  SkeletonList,
  SkeletonTable,
} from "@/components/shared/loading";

export function WorkspaceRouteSkeleton({
  title,
  variant = "table",
}: {
  title: string;
  variant?: "dashboard" | "table" | "graph" | "list" | "form" | "chart";
}) {
  return (
    <CommandCenterShell
      pageTitle={title}
      breadcrumbs={[{ label: "Workspace", href: "/dashboard" }, { label: title }]}
      fullWidth={variant !== "dashboard" && variant !== "form"}
    >
      {variant === "dashboard" ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6">
            {Array.from({ length: 4 }).map((_, i) => (
              <SkeletonCard key={i} lines={1} />
            ))}
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <SkeletonChart variant="bar" height={290} className="xl:col-span-7" />
            <SkeletonChart variant="line" height={290} className="xl:col-span-5" />
          </div>
        </div>
      ) : variant === "graph" ? (
        <GraphLoader message="Loading Graph Intelligence workspace..." />
      ) : variant === "form" ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-[12px] border border-[var(--border-primary)] bg-[var(--bg-surface)] p-6">
            <SkeletonForm fields={3} />
          </div>
          <div className="rounded-[12px] border border-[var(--border-primary)] bg-[var(--bg-surface)] p-6">
            <SkeletonForm fields={3} />
          </div>
        </div>
      ) : variant === "chart" ? (
        <div className="space-y-6">
          <SkeletonTable rows={5} columns={6} />
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <SkeletonChart variant="bar" height={260} />
            <SkeletonChart variant="line" height={260} />
          </div>
        </div>
      ) : variant === "list" ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-4 rounded-[12px] border border-[var(--border-primary)] bg-[var(--bg-surface)] p-5">
            <SkeletonList items={5} />
          </div>
          <div className="xl:col-span-8 rounded-[12px] border border-[var(--border-primary)] bg-[var(--bg-surface)] p-5">
            <SkeletonCard lines={4} />
          </div>
        </div>
      ) : (
        <SkeletonTable rows={8} columns={6} />
      )}
    </CommandCenterShell>
  );
}
