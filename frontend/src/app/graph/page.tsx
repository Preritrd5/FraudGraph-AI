"use client";

import React, { Suspense } from "react";
import { CommandCenterShell } from "@/components/layout/CommandCenterShell";
import { GraphWorkspace } from "@/components/visualization/GraphWorkspace";

export default function GraphIntelligencePage() {
  return (
    <CommandCenterShell
      pageTitle="Graph Intelligence"
      subtitle="Explore account relationships, suspicious transfer paths, and connected clusters in 2D or 3D."
      breadcrumbs={[{ label: "Workspace", href: "/dashboard" }, { label: "Graph Intelligence" }]}
      fullWidth
    >
      <Suspense fallback={<div className="p-6 text-[14px] text-[var(--text-muted)]">Initializing Graph Intelligence Workspace...</div>}>
        <GraphWorkspace />
      </Suspense>
    </CommandCenterShell>
  );
}
