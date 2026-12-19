"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { BrainCircuit, ExternalLink, Search, ShieldAlert } from "lucide-react";
import { CommandCenterShell } from "@/components/layout/CommandCenterShell";
import { useTheme } from "@/components/providers/AppProviders";
import { useAssistantPageContext } from "@/components/ai/AssistantProvider";
import { ExplainabilityWorkbench } from "@/components/xai/ExplainabilityWorkbench";
import { Badge } from "@/components/ui/Badge";
import { buttonVariants } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/FeedbackStates";
import { PageLoader, RefreshIndicator, SkeletonList } from "@/components/shared/loading";
import { SearchInput } from "@/components/ui/Input";
import { RiskIndicator } from "@/components/ui/RiskIndicator";
import {
  PanelBody,
  PanelHeader,
  PanelTitle,
  SurfacePanel,
} from "@/components/ui/SurfacePanel";
import { platformApi } from "@/lib/api/platform";

function ExplainabilityContent() {
  const searchParams = useSearchParams();
  const { user } = useTheme();
  const initialTx = searchParams.get("tx");
  const initialAlert = searchParams.get("alert");

  const [sourceMode, setSourceMode] = useState<"alerts" | "flagged">("alerts");
  const [search, setSearch] = useState("");
  const [selectedTxOverride, setSelectedTxOverride] = useState<string | null>(null);

  const alertsQuery = useQuery({
    queryKey: ["alerts", "xai-selector", user?.id],
    queryFn: () => platformApi.listAlerts({ page: 1, page_size: 25 }),
    enabled: Boolean(user),
  });

  const flaggedTxQuery = useQuery({
    queryKey: ["transactions", "xai-selector", search, user?.id],
    queryFn: () =>
      platformApi.listTransactions({
        page: 1,
        page_size: 25,
        flagged_only: true,
        search: search.trim() || undefined,
      }),
    enabled: Boolean(user),
  });

  const filteredAlerts = useMemo(() => {
    const items = alertsQuery.data?.items ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (a) =>
        a.canonical_account_id.toLowerCase().includes(q) ||
        a.trigger_reason.toLowerCase().includes(q) ||
        (a.transaction_id ?? "").toLowerCase().includes(q)
    );
  }, [alertsQuery.data?.items, search]);

  const activeTxId = useMemo(() => {
    if (selectedTxOverride) return selectedTxOverride;
    if (initialTx) return initialTx;
    const firstAlertWithTx = alertsQuery.data?.items?.find((a) => Boolean(a.transaction_id));
    if (firstAlertWithTx?.transaction_id) return firstAlertWithTx.transaction_id;
    return flaggedTxQuery.data?.items?.[0]?.id ?? null;
  }, [selectedTxOverride, initialTx, alertsQuery.data?.items, flaggedTxQuery.data?.items]);

  useAssistantPageContext(
    activeTxId
      ? {
          context_type: "explainability",
          context_id: activeTxId,
          label: `XAI Dossier ${activeTxId.slice(0, 8)}`,
          route: "/explainability",
        }
      : {
          context_type: "explainability",
          label: "Explainable AI",
          route: "/explainability",
        }
  );

  return (
    <CommandCenterShell
      pageTitle="Explainable AI"
      subtitle="Inspect statistical feature deviations, One-Class SVM sensitivity, optional KernelSHAP attributions, and supporting network evidence."
      breadcrumbs={[
        { label: "Workspace", href: "/dashboard" },
        { label: "Explainable AI" },
      ]}
      fullWidth
      headerActions={
        <div className="flex flex-wrap items-center gap-2.5">
          {initialAlert && (
            <Badge tone="accent" className="font-mono">
              Linked Alert: {initialAlert.slice(0, 8)}
            </Badge>
          )}
          <Link
            href="/alerts"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            Fraud Alerts Queue
          </Link>
        </div>
      }
    >
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Target Selector */}
        <SurfacePanel className="xl:col-span-4">
          <PanelHeader>
            <div className="flex items-center gap-2">
              <Search className="h-[18px] w-[18px] text-[var(--accent-primary-text)]" aria-hidden="true" />
              <PanelTitle>Select Scored Prediction</PanelTitle>
              <RefreshIndicator
                active={flaggedTxQuery.isFetching && !flaggedTxQuery.isLoading}
                label="Filtering..."
              />
            </div>
            <div className="flex items-center gap-1 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-0.5">
              <button
                type="button"
                onClick={() => setSourceMode("alerts")}
                className={`px-2.5 py-1 text-[12px] font-medium rounded-[6px] cursor-pointer ${
                  sourceMode === "alerts"
                    ? "bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                Alerts
              </button>
              <button
                type="button"
                onClick={() => setSourceMode("flagged")}
                className={`px-2.5 py-1 text-[12px] font-medium rounded-[6px] cursor-pointer ${
                  sourceMode === "flagged"
                    ? "bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                Flagged Tx
              </button>
            </div>
          </PanelHeader>
          <PanelBody className="space-y-3">
            <SearchInput
              value={search}
              loading={flaggedTxQuery.isFetching && Boolean(search.trim())}
              onClear={() => setSearch("")}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter account or reason..."
            />

            {sourceMode === "alerts" ? (
              alertsQuery.isLoading ? (
                <SkeletonList items={5} />
              ) : filteredAlerts.length === 0 ? (
                <EmptyState
                  icon={BrainCircuit}
                  title="No alerts match filter"
                  description="Clear filter or switch to Flagged Tx above."
                />
              ) : (
                <div className="space-y-2 max-h-[620px] overflow-y-auto pr-1">
                  {filteredAlerts.map((al) => {
                    const txId = al.transaction_id;
                    const selected = Boolean(txId && activeTxId === txId);
                    return (
                      <button
                        key={al.id}
                        type="button"
                        disabled={!txId}
                        onClick={() => txId && setSelectedTxOverride(txId)}
                        className={`w-full text-left rounded-[8px] border p-3 transition-colors cursor-pointer disabled:opacity-50 ${
                          selected
                            ? "border-[var(--accent-primary)] bg-[var(--nav-active-bg)]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-secondary)] hover:bg-[var(--nav-hover-bg)]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[13px] font-semibold text-[var(--text-primary)]">
                            {al.canonical_account_id}
                          </span>
                          <RiskIndicator
                            tier={al.severity}
                            score={al.composite_risk_score}
                            compact
                          />
                        </div>
                        <p className="mt-1 text-[13px] text-[var(--text-secondary)] line-clamp-2">
                          {al.trigger_reason}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )
            ) : flaggedTxQuery.isLoading ? (
              <SkeletonList items={5} />
            ) : (flaggedTxQuery.data?.items.length ?? 0) === 0 ? (
              <EmptyState
                icon={BrainCircuit}
                title="No flagged transactions found"
                description="Run Replay or clear search filter."
              />
            ) : (
              <div className="space-y-2 max-h-[620px] overflow-y-auto pr-1">
                {flaggedTxQuery.data?.items.map((tx) => {
                  const selected = activeTxId === tx.id;
                  return (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => setSelectedTxOverride(tx.id)}
                      className={`w-full text-left rounded-[8px] border p-3 transition-colors cursor-pointer ${
                        selected
                          ? "border-[var(--accent-primary)] bg-[var(--nav-active-bg)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-secondary)] hover:bg-[var(--nav-hover-bg)]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[13px] font-semibold text-[var(--text-primary)] truncate">
                          {tx.canonical_from} &rarr; {tx.canonical_to}
                        </span>
                        {tx.composite_risk_score !== null && (
                          <RiskIndicator score={tx.composite_risk_score} compact />
                        )}
                      </div>
                      <p className="mt-1 font-mono text-[12px] text-[var(--text-secondary)]">
                        {tx.amount_paid.toLocaleString(undefined, { maximumFractionDigits: 2 })}{" "}
                        {tx.payment_currency} · {tx.payment_format}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </PanelBody>
        </SurfacePanel>

        {/* Right Three-Layer Mathematical Explainability Workbench */}
        <SurfacePanel className="xl:col-span-8">
          <PanelHeader>
            <div className="flex items-center gap-2">
              <BrainCircuit
                className="h-[18px] w-[18px] text-[var(--accent-primary-text)]"
                aria-hidden="true"
              />
              <div>
                <PanelTitle>Three-Layer Explanation Dossier</PanelTitle>
                <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
                  Reuses persisted statistical Z-scores, One-Class SVM feature sensitivity, and causal NetworkX evidence.
                </p>
              </div>
            </div>
            {activeTxId && (
              <Link
                href={`/transactions?search=${encodeURIComponent(activeTxId)}`}
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Inspect in Monitor
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            )}
          </PanelHeader>
          <PanelBody>
            {!activeTxId ? (
              <EmptyState
                icon={BrainCircuit}
                title="Select a prediction to inspect"
                description="Choose an open alert or flagged transaction from the selector panel on the left."
              />
            ) : (
              <ExplainabilityWorkbench transactionId={activeTxId} />
            )}
          </PanelBody>
        </SurfacePanel>
      </div>
    </CommandCenterShell>
  );
}

export default function ExplainabilityPage() {
  return (
    <Suspense fallback={<PageLoader message="Loading Explainable AI Workbench..." />}>
      <ExplainabilityContent />
    </Suspense>
  );
}
