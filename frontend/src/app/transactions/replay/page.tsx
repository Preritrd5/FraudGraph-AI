"use client";

import React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Activity, ArrowRight, BrainCircuit, ShieldAlert } from "lucide-react";
import { CommandCenterShell } from "@/components/layout/CommandCenterShell";
import { useTheme } from "@/components/providers/AppProviders";
import { HistoricalReplayController } from "@/components/transactions/HistoricalReplayController";
import { Badge } from "@/components/ui/Badge";
import { buttonVariants } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/FeedbackStates";
import { RiskIndicator } from "@/components/ui/RiskIndicator";
import { RefreshIndicator, SkeletonList, SkeletonTable } from "@/components/shared/loading";
import {
  PanelBody,
  PanelHeader,
  PanelTitle,
  SurfacePanel,
} from "@/components/ui/SurfacePanel";
import { usePlatformRealtime } from "@/hooks/usePlatformRealtime";
import { platformApi } from "@/lib/api/platform";

export default function TransactionReplayPage() {
  const { user } = useTheme();
  const realtime = usePlatformRealtime(Boolean(user), user?.id ?? null);

  const summaryQuery = useQuery({
    queryKey: ["analytics", "summary", user?.id],
    queryFn: () => platformApi.getAnalyticsSummary(),
    enabled: Boolean(user),
    staleTime: 25_000,
  });

  const flaggedTxQuery = useQuery({
    queryKey: ["transactions", "replay-flagged", user?.id],
    queryFn: () =>
      platformApi.listTransactions({
        page: 1,
        page_size: 10,
        flagged_only: true,
      }),
    enabled: Boolean(user),
  });

  const alertsQuery = useQuery({
    queryKey: ["alerts", "replay-recent", user?.id],
    queryFn: () => platformApi.listAlerts({ page: 1, page_size: 6 }),
    enabled: Boolean(user),
  });

  return (
    <CommandCenterShell
      pageTitle="Transaction Replay"
      subtitle="Simulated chronological transaction streaming over historical records using the active One-Class SVM model."
      breadcrumbs={[
        { label: "Workspace", href: "/dashboard" },
        { label: "Transaction Replay" },
      ]}
      fullWidth
      headerActions={
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge tone={realtime.status === "subscribed" ? "positive" : "warning"}>
            {realtime.status === "subscribed"
              ? "Realtime Active"
              : "Realtime Standby"}
          </Badge>
          <Link
            href="/transactions"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Transaction Monitor
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      }
    >
      {/* Shared Replay Controller reusing unified React Query state & backend replay engine */}
      <HistoricalReplayController variant="full" />

      {/* Explicit Scientific Scope Notice */}
      <SurfacePanel>
        <PanelBody className="py-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[14px] font-medium text-[var(--text-primary)]">
              Simulated Historical Chronological Evaluation Stream
            </p>
            <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
              Dataset:{" "}
              <span className="font-medium text-[var(--text-primary)]">
                {summaryQuery.data?.dataset?.name ?? "IBM AML HI-Small"}
              </span>{" "}
              · Active Model:{" "}
              <span className="font-mono text-[var(--text-primary)]">
                {summaryQuery.data?.active_model?.version_tag ?? "One-Class SVM"}
              </span>{" "}
              · Replay state persists safely across navigation between Dashboard, Transaction Monitor, and Replay Studio.
            </p>
          </div>
          <Link
            href="/graph"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Open Graph Network
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </PanelBody>
      </SurfacePanel>

      {/* Latest Anomaly Detections & Triggered Alerts from Replay / Scored Ledger */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <SurfacePanel className="xl:col-span-7 flex flex-col">
          <PanelHeader>
            <div className="flex items-center gap-2">
              <Activity
                className="h-[18px] w-[18px] text-[var(--accent-primary-text)]"
                aria-hidden="true"
              />
              <div>
                <PanelTitle>Latest Flagged Activity Indicators</PanelTitle>
                <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
                  Highest composite risk transactions from the scored operational slice
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <RefreshIndicator
                active={flaggedTxQuery.isFetching && !flaggedTxQuery.isLoading}
                label="Updating..."
              />
              <Link
                href="/transactions"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                Open Full Ledger
              </Link>
            </div>
          </PanelHeader>
          <PanelBody>
            {flaggedTxQuery.isLoading ? (
              <SkeletonTable rows={6} columns={5} />
            ) : (flaggedTxQuery.data?.items.length ?? 0) === 0 ? (
              <EmptyState
                icon={Activity}
                title="No flagged replay indicators yet"
                description="Start or resume replay above to stream and score chronological records."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-[var(--border-primary)] text-[13px] font-semibold text-[var(--text-secondary)]">
                      <th className="h-11 pr-3">Sender &rarr; Receiver</th>
                      <th className="h-11 px-3 text-right">Amount</th>
                      <th className="h-11 px-3">Channel</th>
                      <th className="h-11 px-3">Risk</th>
                      <th className="h-11 pl-3 text-right">Explain</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] text-[14px]">
                    {flaggedTxQuery.data?.items.map((tx) => (
                      <tr key={tx.id} className="hover:bg-[var(--nav-hover-bg)]">
                        <td className="py-3 pr-3 font-mono text-[13px] whitespace-nowrap">
                          {tx.canonical_from} &rarr; {tx.canonical_to}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          {tx.amount_paid.toLocaleString(undefined, {
                            maximumFractionDigits: 2,
                          })}{" "}
                          <span className="text-[12px] text-[var(--text-muted)]">
                            {tx.payment_currency}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <Badge tone="neutral">{tx.payment_format}</Badge>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          {tx.composite_risk_score !== null ? (
                            <RiskIndicator
                              score={tx.composite_risk_score}
                              compact
                            />
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="py-3 pl-3 text-right whitespace-nowrap">
                          <Link
                            href={`/explainability?tx=${encodeURIComponent(tx.id)}`}
                            className={buttonVariants({
                              variant: "ghost",
                              size: "sm",
                            })}
                          >
                            <BrainCircuit className="h-3.5 w-3.5" />
                            Explain
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </PanelBody>
        </SurfacePanel>

        <SurfacePanel className="xl:col-span-5 flex flex-col">
          <PanelHeader>
            <div className="flex items-center gap-2">
              <ShieldAlert
                className="h-[18px] w-[18px] text-[var(--status-danger)]"
                aria-hidden="true"
              />
              <div>
                <PanelTitle>Triggered Suspicious Alerts</PanelTitle>
                <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
                  Requires analyst review — not definitive fraud proof
                </p>
              </div>
            </div>
            <Link
              href="/alerts"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              View Alerts
            </Link>
          </PanelHeader>
          <PanelBody className="space-y-2.5">
            {alertsQuery.isLoading ? (
              <SkeletonList items={4} />
            ) : (alertsQuery.data?.items.length ?? 0) === 0 ? (
              <EmptyState
                icon={ShieldAlert}
                title="No alerts triggered yet"
                description="Triggered suspicious alerts appear here as replay scores anomalous transactions."
              />
            ) : (
              alertsQuery.data?.items.map((al) => (
                <div
                  key={al.id}
                  className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <RiskIndicator
                      tier={al.severity}
                      score={al.composite_risk_score}
                      compact
                    />
                    <Link
                      href={`/accounts?search=${encodeURIComponent(al.canonical_account_id)}`}
                      className="font-mono text-[13px] text-[var(--accent-primary-text)] hover:underline"
                    >
                      {al.canonical_account_id}
                    </Link>
                  </div>
                  <p className="text-[13px] text-[var(--text-secondary)] line-clamp-2">
                    {al.trigger_reason}
                  </p>
                </div>
              ))
            )}
          </PanelBody>
        </SurfacePanel>
      </div>
    </CommandCenterShell>
  );
}
