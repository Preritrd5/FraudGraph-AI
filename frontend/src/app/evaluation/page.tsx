"use client";

import React from "react";
import { CommandCenterShell } from "@/components/layout/CommandCenterShell";
import { ModelEvaluationView } from "@/components/ml/ModelEvaluationView";

export default function ModelEvaluationPage() {
  return (
    <CommandCenterShell
      pageTitle="Model Evaluation"
      subtitle="Scientific evaluation across One-Class SVM feature tiers (Tier 1 to Tier 3) and unsupervised outlier benchmarks."
      breadcrumbs={[
        { label: "Workspace", href: "/dashboard" },
        { label: "Model Evaluation" },
      ]}
      fullWidth
    >
      <ModelEvaluationView />
    </CommandCenterShell>
  );
}
