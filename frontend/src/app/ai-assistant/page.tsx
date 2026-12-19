"use client";

import React from "react";
import { CommandCenterShell } from "@/components/layout/CommandCenterShell";
import { AssistantWorkspace } from "@/components/ai/AssistantWorkspace";

export default function AiAssistantPage() {
  return (
    <CommandCenterShell
      pageTitle="AI Assistant"
      subtitle="Explore financial data, understand anomalies and investigate financial relationships with intelligent analytical assistance."
      breadcrumbs={[
        { label: "Workspace", href: "/dashboard" },
        { label: "AI Assistant" },
      ]}
      fullWidth
    >
      <AssistantWorkspace />
    </CommandCenterShell>
  );
}
