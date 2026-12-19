"use client";

import React from "react";
import { CommandCenterShell } from "@/components/layout/CommandCenterShell";
import { DatasetManagementView } from "@/components/ml/DatasetManagementView";

export default function DatasetManagementPage() {
  return (
    <CommandCenterShell
      pageTitle="Dataset Management"
      subtitle="Inspect registered dataset provenance, data quality validations, chronological partitions, and feature tiers."
      breadcrumbs={[
        { label: "Workspace", href: "/dashboard" },
        { label: "Dataset Management" },
      ]}
      fullWidth
    >
      <DatasetManagementView />
    </CommandCenterShell>
  );
}
