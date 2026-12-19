"use client";

import React from "react";
import { CommandCenterShell } from "@/components/layout/CommandCenterShell";
import { ExperimentLabView } from "@/components/ml/ExperimentLabView";

export default function MachineLearningLabPage() {
  return (
    <CommandCenterShell
      pageTitle="ML Laboratory"
      subtitle="Configure One-Class SVM, Isolation Forest, and LOF experiments, monitor training jobs, and promote active models."
      breadcrumbs={[
        { label: "Workspace", href: "/dashboard" },
        { label: "ML Laboratory" },
      ]}
      fullWidth
    >
      <ExperimentLabView />
    </CommandCenterShell>
  );
}
