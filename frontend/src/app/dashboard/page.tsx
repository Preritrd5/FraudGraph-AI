"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  ArrowRight,
  Bell,
  Briefcase,
  ChevronDown,
  ChevronUp,
  Database,
  LogIn,
  Network,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Square,
} from "lucide-react";
import { CommandCenterShell } from "@/components/layout/CommandCenterShell";
import { useTheme } from "@/components/providers/AppProviders";
import {
  PanelBody,
  PanelHeader,
  PanelTitle,
  SurfacePanel,
} from "@/components/ui/SurfacePanel";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { RiskIndicator, riskTierFromNumeric } from "@/components/ui/RiskIndicator";
import {
  EmptyState,
  ErrorState,
  ProgressBar,
  useToast,
} from "@/components/ui/FeedbackStates";
import {
  PageLoader,
  RefreshIndicator,
  Skeleton,
  SkeletonCard,
  SkeletonChart,
  SkeletonList,
  SkeletonTable,
} from "@/components/shared/loading";
import { PlotlyChart } from "@/components/charts/PlotlyChart";
import { usePlatformRealtime } from "@/hooks/usePlatformRealtime";
import { fetchBackendHealth } from "@/lib/api/health";
import { platformApi } from "@/lib/api/platform";
import { getChartPalette } from "@/lib/theme/palette";

const RISK_BAND_ORDER = [
  { prefix: "0-20", label: "0-20" },
  { prefix: "20-40", label: "20-40" },
  { prefix: "40-70", label: "40-70" },
  { prefix: "70-85", label: "70-85" },
  { prefix: "85-100", label: "85-100" },
];

function formatAlgorithmLabel(alg?: string | null): string {
  if (!alg) return "One-Class SVM";
  if (alg === "one_class_svm") return "One-Class SVM";
  if (alg === "isolation_forest") return "Isolation Forest";
  if (alg === "lof") return "Local Outlier Factor";
  return alg;
}

function formatTierLabel(tier?: string | null): string {
  if (!tier) return "Graph-Enhanced Features";
  if (tier === "tier3_graph") return "Graph-Enhanced (Tier 3)";
  if (tier === "tier2_behaviour") return "Behavioural (Tier 2)";
  if (tier === "tier1_tx") return "Transaction Base (Tier 1)";
  return tier;
}

function formatAlertSummary(reason: string): { headline: string; detail: string } {
  const scoreMatch = reason.match(/\[score=([0-9.-]+)\]/i);
  const devMatch = reason.match(/deviations:\s*(.+)$/i);
  const headline = scoreMatch
    ? `Unusual transaction anomaly detected (Score ${scoreMatch[1]})`
    : "Suspicious activity indicator flagged for review";
  const detail = devMatch ? `Primary drivers: ${devMatch[1]}` : reason;
  return { headline, detail };
}

export default function DashboardPage() {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const { user, authLoading, theme } = useTheme();
  const [bucketHours, setBucketHours] = useState<number>(6);
  const [showProvenance, setShowProvenance] = useState(false);

  const realtime = usePlatformRealtime(Boolean(user), user?.id ?? null);

  const healthQuery = useQuery({
    queryKey: ["backend-health", false],
    queryFn: () => fetchBackendHealth(false),
    staleTime: 25_000,
  });

  const summaryQuery = useQuery({
    queryKey: ["analytics", "summary", user?.id],
    queryFn: () => platformApi.getAnalyticsSummary(),
    enabled: Boolean(user),
  });

  const trendsQuery = useQuery({
    queryKey: ["analytics", "trends", bucketHours, user?.id],
    queryFn: () => platformApi.getAnalyticsTrends(bucketHours),
    enabled: Boolean(user),
  });

  const distQuery = useQuery({
    queryKey: ["analytics", "distribution", user?.id],
    queryFn: () => platformApi.getRiskDistribution(),
    enabled: Boolean(user),
  });

  const clustersQuery = useQuery({
    queryKey: ["analytics", "clusters", user?.id],
    queryFn: () => platformApi.getAnalyticsClusters(8),
    enabled: Boolean(user),
  });

  const alertsQuery = useQuery({
    queryKey: ["alerts", "dashboard-stream", user?.id],
    queryFn: () => platformApi.listAlerts({ page: 1, page_size: 6 }),
    enabled: Boolean(user),
  });

  const suspiciousTxQuery = useQuery({
    queryKey: ["transactions", "dashboard-flagged", user?.id],
    queryFn: () => platformApi.listTransactions({ page: 1, page_size: 6, flagged_only: true }),
    enabled: Boolean(user),
  });

  const replayQuery = useQuery({
    queryKey: ["replay", "dashboard-sessions", user?.id],
    queryFn: () => platformApi.listReplaySessions(),
    enabled: Boolean(user),
    refetchInterval: (q) => {
      const first = q.state.data?.[0];
      return first?.status === "running" ? 4000 : false;
    },
  });

  const casesQuery = useQuery({
    queryKey: ["cases", "dashboard-overview", user?.id],
    queryFn: () => platformApi.listCases({ page: 1, page_size: 5 }),
    enabled: Boolean(user),
  });

  const replayActionMutation = useMutation({
    mutationFn: async (action: "create" | "start" | "pause" | "resume" | "stop") => {
      const dsId = summaryQuery.data?.dataset?.id;
      const latest = replayQuery.data?.[0];
      if (action === "create") {
        if (!dsId) throw new Error("No active dataset available.");
        return platformApi.createReplaySession({
          dataset_id: dsId,
          speed_multiplier: 5,
          start_row_index: 0,
          end_row_index: Math.max(100, Math.min(2000, summaryQuery.data?.monitored_transactions ?? 1000)),
        });
      }
      if (!latest) throw new Error("No replay session initialized yet.");
      if (action === "start") return platformApi.startReplay(latest.id);
      if (action === "pause") return platformApi.pauseReplay(latest.id);
      if (action === "resume") return platformApi.resumeReplay(latest.id);
      return platformApi.stopReplay(latest.id);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["replay"] });
      void queryClient.invalidateQueries({ queryKey: ["analytics", "summary"] });
    },
    onError: (err) => {
      pushToast({
        title: "Replay update failed",
        description: err instanceof Error ? err.message : "Operation failed.",
        tone: "danger",
      });
    },
  });

  const cp = getChartPalette(theme);
  const accent = cp.primaryAccent;
  const danger = cp.criticalRed;
  const warn = cp.warningAmber;

  const summary = summaryQuery.data;
  const trends = trendsQuery.data?.items ?? [];
  const dist = distQuery.data;
  const clusters = clustersQuery.data?.live_clusters ?? [];
  const alerts = alertsQuery.data?.items ?? [];
  const suspiciousTx = suspiciousTxQuery.data?.items ?? [];
  const latestSession = replayQuery.data?.[0] ?? null;
  const recentCases = casesQuery.data?.items ?? [];

  const isBackgroundRefreshing =
    (summaryQuery.isFetching && !summaryQuery.isLoading) ||
    (trendsQuery.isFetching && !trendsQuery.isLoading) ||
    (distQuery.isFetching && !distQuery.isLoading) ||
    (clustersQuery.isFetching && !clustersQuery.isLoading) ||
    (alertsQuery.isFetching && !alertsQuery.isLoading) ||
    (suspiciousTxQuery.isFetching && !suspiciousTxQuery.isLoading);

  const isRefreshingAll =
    summaryQuery.isRefetching ||
    trendsQuery.isRefetching ||
    distQuery.isRefetching ||
    clustersQuery.isRefetching;

  const replayPct = useMemo(() => {
    if (!latestSession) return 0;
    const span = Math.max(1, latestSession.end_row_index - latestSession.start_row_index + 1);
    return Math.min(100, Math.round((latestSession.processed_count / span) * 100));
  }, [latestSession]);

  const normalizedRiskBins = useMemo(() => {
    const raw = dist?.transaction_bins ?? [];
    if (raw.length === 0) return [];
    return RISK_BAND_ORDER.map((band) => {
      const matched = raw.find((item) => item.band.startsWith(band.prefix));
      return {
        label: band.label,
        count: matched ? matched.count : 0,
      };
    });
  }, [dist]);

  return (
    <CommandCenterShell
      pageTitle="Dashboard"
      subtitle="Monitor financial activity, review anomalies and investigate account relationships."
      breadcrumbs={[{ label: "Workspace" }, { label: "Dashboard" }]}
      headerActions={
        user ? (
          <div className="flex flex-wrap items-center gap-2.5">
            <RefreshIndicator active={isBackgroundRefreshing} label="Refreshing..." />
            <Badge tone={realtime.status === "subscribed" ? "positive" : "warning"}>
              <Radio className="h-3.5 w-3.5" aria-hidden="true" />
              {realtime.status === "subscribed" ? "Realtime Connected" : "Realtime Standby"}
            </Badge>
            <Button
              variant="outline"
              size="md"
              loading={isRefreshingAll}
              onClick={() => {
                void summaryQuery.refetch();
                void trendsQuery.refetch();
                void distQuery.refetch();
                void clustersQuery.refetch();
                void alertsQuery.refetch();
                void suspiciousTxQuery.refetch();
                void replayQuery.refetch();
                void casesQuery.refetch();
              }}
            >
              {!isRefreshingAll && <RefreshCw className="h-4 w-4" aria-hidden="true" />}
              {isRefreshingAll ? "Refreshing..." : "Refresh"}
            </Button>
          </div>
        ) : undefined
      }
    >
      {/* Initial Session Restoration */}
      {authLoading && (
        <PageLoader message="Preparing your dashboard..." fullScreen={false} />
      )}

      {/* Compact Unauthenticated Workspace Entry */}
      {!authLoading && !user && (
        <SurfacePanel>
          <PanelBody className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 py-5">
            <div className="space-y-1">
              <p className="text-[16px] font-medium text-[var(--text-primary)]">
                Sign in to access the financial intelligence workspace
              </p>
              <p className="text-[14px] text-[var(--text-secondary)]">
                Monitored datasets, anomaly telemetry, and graph investigations are protected by Supabase Authentication. Service status:{" "}
                <span className="font-mono text-[var(--text-primary)]">
                  {healthQuery.data?.status ?? "checking..."}
                </span>
              </p>
            </div>
            <Link
              href="/login"
              className={buttonVariants({ variant: "primary", size: "md", className: "shrink-0" })}
            >
              <LogIn className="h-4 w-4" />
              Sign In
            </Link>
          </PanelBody>
        </SurfacePanel>
      )}

      {/* Authenticated Complete Dashboard */}
      {user && (
        <div className="space-y-8">
          {summaryQuery.isError && (
            <ErrorState
              title="Unable to load dashboard telemetry"
              message={
                summaryQuery.error instanceof Error
                  ? summaryQuery.error.message
                  : "Check backend service connection."
              }
              onRetry={() => void summaryQuery.refetch()}
            />
          )}

          {/* Section 2 — 4 Primary KPI Cards */}
          <section aria-label="Key Performance Indicators">
            {summaryQuery.isLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6">
                {Array.from({ length: 4 }).map((_, i) => (
                  <SkeletonCard key={i} lines={1} showAction />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6">
                <SurfacePanel>
                  <PanelBody className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[14px] font-medium text-[var(--text-secondary)]">
                        Transactions Analyzed
                      </p>
                      <Link
                        href="/transactions"
                        className="text-[13px] font-medium text-[var(--accent-primary-text)] hover:underline"
                      >
                        Ledger
                      </Link>
                    </div>
                    <p className="font-mono text-[30px] sm:text-[32px] font-semibold leading-[1.15] tracking-[-0.02em] tabular-nums text-[var(--text-primary)]">
                      {(summary?.monitored_transactions ?? 0).toLocaleString()}
                    </p>
                    <p className="text-[13px] text-[var(--text-muted)]">
                      Of {(summary?.total_source_transactions ?? 0).toLocaleString()} dataset records
                    </p>
                  </PanelBody>
                </SurfacePanel>

                <SurfacePanel>
                  <PanelBody className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[14px] font-medium text-[var(--text-secondary)]">
                        Suspicious Indicators
                      </p>
                      <Link
                        href="/transactions?flagged=true"
                        className="text-[13px] font-medium text-[var(--accent-primary-text)] hover:underline"
                      >
                        Inspect
                      </Link>
                    </div>
                    <p className="font-mono text-[30px] sm:text-[32px] font-semibold leading-[1.15] tracking-[-0.02em] tabular-nums text-[var(--status-danger)]">
                      {(summary?.suspicious_transactions ?? 0).toLocaleString()}
                    </p>
                    <p className="text-[13px] text-[var(--text-muted)]">
                      {(summary?.suspicious_rate_pct ?? 0).toFixed(2)}% flagged ({(summary?.uncertain_boundary_transactions ?? 0).toLocaleString()} borderline)
                    </p>
                  </PanelBody>
                </SurfacePanel>

                <SurfacePanel>
                  <PanelBody className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[14px] font-medium text-[var(--text-secondary)]">
                        High-Risk Accounts
                      </p>
                      <Link
                        href="/accounts"
                        className="text-[13px] font-medium text-[var(--accent-primary-text)] hover:underline"
                      >
                        Profiles
                      </Link>
                    </div>
                    <p className="font-mono text-[30px] sm:text-[32px] font-semibold leading-[1.15] tracking-[-0.02em] tabular-nums text-[var(--status-warning)]">
                      {(summary?.high_risk_accounts ?? 0).toLocaleString()}
                    </p>
                    <p className="text-[13px] text-[var(--text-muted)]">
                      Across {(summary?.total_accounts ?? 0).toLocaleString()} monitored accounts
                    </p>
                  </PanelBody>
                </SurfacePanel>

                <SurfacePanel>
                  <PanelBody className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[14px] font-medium text-[var(--text-secondary)]">
                        Open Alerts
                      </p>
                      <Link
                        href="/alerts"
                        className="text-[13px] font-medium text-[var(--accent-primary-text)] hover:underline"
                      >
                        Review
                      </Link>
                    </div>
                    <p className="font-mono text-[30px] sm:text-[32px] font-semibold leading-[1.15] tracking-[-0.02em] tabular-nums text-[var(--text-primary)]">
                      {(summary?.open_alerts ?? 0).toLocaleString()}
                    </p>
                    <p className="text-[13px] text-[var(--status-danger)]">
                      {(summary?.critical_alerts ?? 0).toLocaleString()} critical priority awaiting review
                    </p>
                  </PanelBody>
                </SurfacePanel>
              </div>
            )}
          </section>

          {/* Section 3 — Dataset & Model Intelligence (Progressive Disclosure) */}
          <SurfacePanel>
            <PanelHeader>
              <div className="flex items-center gap-2.5">
                <Database className="h-[18px] w-[18px] text-[var(--accent-primary-text)]" aria-hidden="true" />
                <PanelTitle>
                  {summary?.dataset?.name ?? "Dataset & Model Intelligence"}
                </PanelTitle>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowProvenance((prev) => !prev)}
                aria-expanded={showProvenance}
              >
                <span>Model information</span>
                {showProvenance ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </Button>
            </PanelHeader>
            <PanelBody className="space-y-4">
              {summaryQuery.isLoading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {Array.from({ length: 4 }).map((_, idx) => (
                    <div key={idx} className="space-y-2">
                      <Skeleton className="h-3.5 w-28" />
                      <Skeleton className="h-5 w-36" />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                <div>
                  <p className="text-[13px] text-[var(--text-muted)]">Full Dataset Size</p>
                  <p className="mt-1 text-[15px] font-medium text-[var(--text-primary)] font-mono tabular-nums">
                    {(summary?.total_source_transactions ?? 0).toLocaleString()} records
                  </p>
                </div>
                <div>
                  <p className="text-[13px] text-[var(--text-muted)]">Analyzed &amp; Scored Subset</p>
                  <p className="mt-1 text-[15px] font-medium text-[var(--text-primary)] font-mono tabular-nums">
                    {(summary?.monitored_transactions ?? 0).toLocaleString()} / {(summary?.scored_transactions ?? 0).toLocaleString()} scored
                  </p>
                </div>
                <div>
                  <p className="text-[13px] text-[var(--text-muted)]">Active Model</p>
                  <p className="mt-1 text-[15px] font-medium text-[var(--text-primary)]">
                    {formatAlgorithmLabel(summary?.active_model?.algorithm)}
                  </p>
                </div>
                <div>
                  <p className="text-[13px] text-[var(--text-muted)]">Feature Configuration</p>
                  <p className="mt-1 text-[15px] font-medium text-[var(--text-primary)]">
                    {formatTierLabel(summary?.active_model?.feature_tier)}
                  </p>
                </div>
              </div>
              )}

              {showProvenance && (
                <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4 text-[14px] space-y-2.5">
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-[13px]">
                    <div>
                      <span className="text-[var(--text-muted)] block">Model Version Identifier</span>
                      <span className="font-mono text-[var(--text-primary)] break-all">
                        {summary?.active_model?.version_tag ?? "None"}
                      </span>
                    </div>
                    <div>
                      <span className="text-[var(--text-muted)] block">Active Anomaly Threshold</span>
                      <span className="font-mono text-[var(--text-primary)]">
                        τ = {(summary?.active_model?.decision_threshold ?? 0).toFixed(4)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[var(--text-muted)] block">Normal Sample Training Budget</span>
                      <span className="font-mono text-[var(--text-primary)]">
                        {(summary?.active_model?.normal_sample_limit ?? 0).toLocaleString()} normal samples
                      </span>
                    </div>
                    <div>
                      <span className="text-[var(--text-muted)] block">Mean Composite Risk Score</span>
                      <span className="font-mono text-[var(--text-primary)]">
                        {(summary?.mean_risk_score ?? 0).toFixed(1)} / 100
                      </span>
                    </div>
                  </div>
                  <p className="text-[13px] text-[var(--text-secondary)]">
                    Operational analysis covers a chronological evaluation slice of IBM AML HI-Small. Anomaly indicators highlight statistical deviations requiring analyst verification—not automated proof of criminal activity.
                  </p>
                </div>
              )}
            </PanelBody>
          </SurfacePanel>

          {/* Section 4 — Transaction Analytics (Unit-Separated Charts) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
            <SurfacePanel className="xl:col-span-7 flex flex-col">
              <PanelHeader>
                <div>
                  <PanelTitle>Transaction Activity</PanelTitle>
                  <p className="text-[14px] text-[var(--text-secondary)] mt-1">
                    Total transaction volume compared with flagged suspicious transaction counts
                  </p>
                </div>
                <div className="flex items-center gap-1 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-1">
                  {[1, 6, 12, 24].map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => setBucketHours(h)}
                      className={`px-3 py-1.5 text-[13px] font-medium rounded-[6px] transition-colors cursor-pointer ${
                        bucketHours === h
                          ? "bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] font-semibold"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {h}h
                    </button>
                  ))}
                </div>
              </PanelHeader>
              <PanelBody>
                {trendsQuery.isLoading ? (
                  <SkeletonChart variant="bar" height={305} />
                ) : trends.length === 0 ? (
                  <EmptyState
                    icon={Activity}
                    title="No transaction activity available"
                    description="Ingest a dataset slice or run Replay to populate chronological activity."
                  />
                ) : (
                  <PlotlyChart
                    height={305}
                    ariaSummary="Dual-axis bar and line chart comparing total transaction counts and flagged suspicious indicator counts over time."
                    data={[
                      {
                        x: trends.map((t) => t.bucket_start),
                        y: trends.map((t) => t.tx_count),
                        type: "bar",
                        name: "Total Transactions",
                        marker: { color: accent, opacity: 0.35 },
                      },
                      {
                        x: trends.map((t) => t.bucket_start),
                        y: trends.map((t) => t.flagged_count),
                        type: "scatter",
                        mode: "lines+markers",
                        name: "Suspicious Indicators",
                        yaxis: "y2",
                        line: { color: danger, width: 2.5 },
                        marker: { size: 6 },
                      },
                    ]}
                    layout={{
                      margin: { l: 64, r: 72, t: 24, b: 68 },
                      xaxis: { automargin: true },
                      yaxis: { title: { text: "Total Transactions" }, automargin: true },
                      yaxis2: {
                        title: {
                          text: "Suspicious Count",
                          standoff: 12,
                          font: { size: 13, color: cp.text },
                        },
                        overlaying: "y",
                        side: "right",
                        showgrid: false,
                        tickfont: { size: 13, color: cp.text },
                        automargin: true,
                      },
                    }}
                  />
                )}
              </PanelBody>
            </SurfacePanel>

            <SurfacePanel className="xl:col-span-5 flex flex-col">
              <PanelHeader>
                <div>
                  <PanelTitle>Average Risk Trend</PanelTitle>
                  <p className="text-[14px] text-[var(--text-secondary)] mt-1">
                    Mean risk score per interval on the normalized 0–100 scale
                  </p>
                </div>
              </PanelHeader>
              <PanelBody>
                {trendsQuery.isLoading ? (
                  <SkeletonChart variant="line" height={305} />
                ) : trends.length === 0 ? (
                  <EmptyState
                    icon={Activity}
                    title="No risk trend data available"
                    description="Score operational transactions to observe average risk index trends."
                  />
                ) : (
                  <PlotlyChart
                    height={305}
                    ariaSummary="Line chart of average composite risk index over time on a 0 to 100 scale."
                    data={[
                      {
                        x: trends.map((t) => t.bucket_start),
                        y: trends.map((t) => Number(t.avg_risk_score.toFixed(2))),
                        type: "scatter",
                        mode: "lines+markers",
                        fill: "tozeroy",
                        name: "Average Risk Index (0–100)",
                        line: { color: warn, width: 2.5 },
                        marker: { size: 6 },
                      },
                    ]}
                    layout={{
                      margin: { l: 62, r: 24, t: 24, b: 68 },
                      xaxis: { automargin: true },
                      yaxis: {
                        title: { text: "Risk Index (0–100)" },
                        range: [0, 100],
                        automargin: true,
                      },
                      showlegend: true,
                    }}
                  />
                )}
              </PanelBody>
            </SurfacePanel>
          </div>

          {/* Section 5 & Section 6 — Risk Intelligence + Network Clusters */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
            <SurfacePanel className="xl:col-span-5 flex flex-col">
              <PanelHeader>
                <div>
                  <PanelTitle>Risk Distribution</PanelTitle>
                  <p className="text-[14px] text-[var(--text-secondary)] mt-1">
                    Scored transaction counts across all 0–100 risk score intervals
                  </p>
                </div>
              </PanelHeader>
              <PanelBody className="space-y-5">
                {distQuery.isLoading ? (
                  <SkeletonChart variant="distribution" height={245} />
                ) : normalizedRiskBins.length === 0 ? (
                  <EmptyState
                    icon={Activity}
                    title="No scored predictions yet"
                    description="Run batch scoring or start Replay to populate risk score bands."
                  />
                ) : (
                  <>
                    <PlotlyChart
                      height={245}
                      ariaSummary="Bar chart of scored transaction counts across all five risk score bands from 0-20 through 85-100."
                      data={[
                        {
                          x: normalizedRiskBins.map((b) => b.label),
                          y: normalizedRiskBins.map((b) => b.count),
                          type: "bar",
                          marker: {
                            color: [cp.positiveGreen, cp.primaryAccent, warn, cp.highOrange, danger],
                          },
                          name: "Transactions",
                        },
                      ]}
                      layout={{
                        margin: { l: 58, r: 18, t: 18, b: 46 },
                        yaxis: { title: { text: "Transactions" }, automargin: true },
                        showlegend: false,
                      }}
                    />
                    <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
                      <p className="text-[13px] font-semibold text-[var(--text-secondary)]">
                        Account Risk Breakdown
                      </p>
                      <div className="grid grid-cols-1 xs:grid-cols-3 divide-y xs:divide-y-0 xs:divide-x divide-[var(--border-subtle)]">
                        {(dist?.account_tiers ?? []).map((t, idx) => (
                          <div
                            key={t.risk_tier}
                            className={`flex flex-col items-start gap-1.5 py-1.5 ${idx > 0 ? "xs:pl-4" : ""} pr-3`}
                          >
                            <RiskIndicator tier={t.risk_tier} compact />
                            <span className="font-mono text-[16px] font-semibold tabular-nums text-[var(--text-primary)]">
                              {t.count.toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </PanelBody>
            </SurfacePanel>

            <SurfacePanel className="xl:col-span-7 flex flex-col">
              <PanelHeader className="flex-wrap sm:flex-nowrap items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <Network className="h-[18px] w-[18px] mt-0.5 shrink-0 text-[var(--accent-secondary-text)]" aria-hidden="true" />
                  <div className="min-w-0">
                    <PanelTitle>High-Risk Network Clusters</PanelTitle>
                    <p className="text-[14px] text-[var(--text-secondary)] mt-0.5">
                      {(clustersQuery.data?.node_count ?? 0).toLocaleString()} accounts · {(clustersQuery.data?.edge_count ?? 0).toLocaleString()} transfers · {(clustersQuery.data?.community_count ?? 0).toLocaleString()} communities
                    </p>
                  </div>
                </div>
                <Link
                  href="/graph"
                  className={buttonVariants({ variant: "outline", size: "sm", className: "shrink-0" })}
                >
                  Open Graph Analysis
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </PanelHeader>
              <PanelBody>
                {clustersQuery.isLoading ? (
                  <SkeletonTable rows={5} columns={5} />
                ) : clusters.length === 0 ? (
                  <EmptyState
                    icon={Network}
                    title="No multi-account clusters materialized"
                    description="Load operational transactions to inspect community clusters."
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead>
                        <tr className="border-b border-[var(--border-primary)] text-[13px] font-semibold text-[var(--text-secondary)]">
                          <th className="h-11 pr-3">Cluster</th>
                          <th className="h-11 px-3 text-right">Accounts</th>
                          <th className="h-11 px-3 text-right">Transfers</th>
                          <th className="h-11 px-3 text-right">Flagged</th>
                          <th className="h-11 px-3 text-right">Mean Risk</th>
                          <th className="h-11 pl-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)] text-[14px]">
                        {clusters.map((c) => (
                          <tr key={c.cluster_id} className="hover:bg-[var(--nav-hover-bg)]">
                            <td className="py-3 pr-3 whitespace-nowrap font-mono font-semibold text-[var(--accent-primary-text)]">
                              <Link href={`/graph?cluster=${encodeURIComponent(c.cluster_id)}`} className="hover:underline">
                                {c.cluster_id}
                              </Link>
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums">{c.node_count}</td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums">{c.edge_count}</td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-[var(--status-danger)]">
                              {c.flagged_edge_count}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums">
                              {c.mean_risk_score.toFixed(1)}
                            </td>
                            <td className="py-3 pl-3 whitespace-nowrap">
                              <Badge
                                tone={c.classification_note === "requires_review" ? "warning" : "neutral"}
                              >
                                {c.classification_note === "requires_review" ? "Requires Review" : "Ordinary Community"}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </PanelBody>
            </SurfacePanel>
          </div>

          {/* Section 7 & Section 9 — Transaction Replay + Investigation Overview */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
            <SurfacePanel className="xl:col-span-6 flex flex-col">
              <PanelHeader className="items-start justify-between gap-3">
                <div>
                  <PanelTitle>Historical Transaction Replay</PanelTitle>
                  <p className="text-[14px] text-[var(--text-secondary)] mt-0.5">
                    Simulated replay over historical records (not a live banking feed)
                  </p>
                </div>
                <Badge tone={latestSession?.status === "running" ? "positive" : "neutral"} className="capitalize">
                  {latestSession ? latestSession.status : "No session"}
                </Badge>
              </PanelHeader>
              <PanelBody className="space-y-4">
                <div className="grid grid-cols-3 gap-4 text-[14px]">
                  <div>
                    <span className="text-[13px] text-[var(--text-muted)] block">Processed</span>
                    <span className="font-mono text-[16px] font-semibold tabular-nums">
                      {(latestSession?.processed_count ?? 0).toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-[13px] text-[var(--text-muted)] block">Alerts Triggered</span>
                    <span className="font-mono text-[16px] font-semibold tabular-nums text-[var(--status-danger)]">
                      {(latestSession?.alerts_generated ?? 0).toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-[13px] text-[var(--text-muted)] block">Speed</span>
                    <span className="font-mono text-[16px] font-semibold tabular-nums">
                      {latestSession?.speed_multiplier ?? 5}x
                    </span>
                  </div>
                </div>

                <ProgressBar
                  value={replayPct}
                  label={
                    latestSession
                      ? `Rows ${latestSession.start_row_index.toLocaleString()} to ${latestSession.end_row_index.toLocaleString()} (${replayPct}%)`
                      : "Replay idle"
                  }
                  tone={latestSession?.status === "running" ? "accent" : "positive"}
                />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {!latestSession ? (
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={!summary?.dataset?.id || replayActionMutation.isPending}
                        onClick={() => replayActionMutation.mutate("create")}
                      >
                        <Play className="h-4 w-4" /> Initialize Replay
                      </Button>
                    ) : (
                      <>
                        {(latestSession.status === "idle" || latestSession.status === "stopped") && (
                          <Button
                            size="sm"
                            variant="primary"
                            disabled={replayActionMutation.isPending}
                            onClick={() => replayActionMutation.mutate("start")}
                          >
                            <Play className="h-4 w-4" /> Start Replay
                          </Button>
                        )}
                        {(latestSession.status === "completed" || latestSession.status === "failed") && (
                          <Button
                            size="sm"
                            variant="primary"
                            disabled={!summary?.dataset?.id || replayActionMutation.isPending}
                            onClick={() => replayActionMutation.mutate("create")}
                          >
                            <Play className="h-4 w-4" /> New Replay Session
                          </Button>
                        )}
                        {latestSession.status === "paused" && (
                          <Button
                            size="sm"
                            variant="primary"
                            disabled={replayActionMutation.isPending}
                            onClick={() => replayActionMutation.mutate("resume")}
                          >
                            <Play className="h-4 w-4" /> Resume
                          </Button>
                        )}
                        {latestSession.status === "running" && (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={replayActionMutation.isPending}
                            onClick={() => replayActionMutation.mutate("pause")}
                          >
                            <Pause className="h-4 w-4" /> Pause
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={
                            replayActionMutation.isPending ||
                            (latestSession.status !== "running" && latestSession.status !== "paused")
                          }
                          onClick={() => replayActionMutation.mutate("stop")}
                        >
                          <Square className="h-4 w-4" /> Stop
                        </Button>
                      </>
                    )}
                  </div>
                  <Link href="/transactions/replay" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                    Full Replay Controls
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </PanelBody>
            </SurfacePanel>

            <SurfacePanel className="xl:col-span-6 flex flex-col">
              <PanelHeader className="items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <Briefcase className="h-[18px] w-[18px] mt-0.5 text-[var(--accent-primary-text)]" aria-hidden="true" />
                  <div>
                    <PanelTitle>Investigation Overview</PanelTitle>
                    <p className="text-[14px] text-[var(--text-secondary)] mt-0.5">
                      {(casesQuery.data?.total ?? 0).toLocaleString()} cases owned by your account
                    </p>
                  </div>
                </div>
                <Link
                  href="/investigations"
                  className={buttonVariants({ variant: "outline", size: "sm", className: "shrink-0" })}
                >
                  Open Investigations
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </PanelHeader>
              <PanelBody>
                {casesQuery.isLoading ? (
                  <SkeletonList items={3} />
                ) : recentCases.length === 0 ? (
                  <EmptyState
                    icon={Briefcase}
                    title="No active cases yet"
                    description="Create an investigation case from any alert or inside Investigation Workspace."
                  />
                ) : (
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {recentCases.map((c) => (
                      <div key={c.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <Link
                              href={`/investigations?case=${encodeURIComponent(c.id)}`}
                              className="font-mono text-[13px] font-semibold text-[var(--accent-primary-text)] hover:underline"
                            >
                              {c.case_number}
                            </Link>
                            <Badge tone="neutral" showIcon={false} className="capitalize">
                              {c.status.replace("_", " ")}
                            </Badge>
                          </div>
                          <p className="text-[14px] font-medium text-[var(--text-primary)] truncate mt-0.5">
                            {c.title}
                          </p>
                        </div>
                        <RiskIndicator tier={c.priority} compact />
                      </div>
                    ))}
                  </div>
                )}
              </PanelBody>
            </SurfacePanel>
          </div>

          {/* Section 8 — Recent Suspicious Activity Table */}
          <SurfacePanel>
            <PanelHeader className="items-start justify-between gap-3">
              <div>
                <PanelTitle>Recent Suspicious Activity</PanelTitle>
                <p className="text-[14px] text-[var(--text-secondary)] mt-0.5">
                  Flagged operational transactions ordered by latest evaluation
                </p>
              </div>
              <Link href="/transactions?flagged=true" className={buttonVariants({ variant: "outline", size: "sm" })}>
                View All Transactions
                <ArrowRight className="h-4 w-4" />
              </Link>
            </PanelHeader>
            <PanelBody>
              {suspiciousTxQuery.isLoading ? (
                <SkeletonTable rows={5} columns={6} />
              ) : suspiciousTx.length === 0 ? (
                <EmptyState
                  icon={Activity}
                  title="No flagged transactions recorded"
                  description="Flagged suspicious transactions appear here once scored."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-[var(--border-primary)] text-[13px] font-semibold text-[var(--text-secondary)]">
                        <th className="h-11 pr-3">Transaction ID</th>
                        <th className="h-11 px-3">Sender Account</th>
                        <th className="h-11 px-3">Channel</th>
                        <th className="h-11 px-3 text-right">Amount (USD)</th>
                        <th className="h-11 px-3 text-right">Anomaly Score</th>
                        <th className="h-11 px-3">Priority</th>
                        <th className="h-11 pl-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)] text-[14px]">
                      {suspiciousTx.map((tx) => (
                        <tr key={tx.id} className="hover:bg-[var(--nav-hover-bg)]">
                          <td className="py-3 pr-3 font-mono text-[13px] text-[var(--text-primary)]">
                            {tx.tx_external_id}
                          </td>
                          <td className="py-3 px-3 font-mono text-[13px]">
                            <Link
                              href={`/accounts?search=${encodeURIComponent(tx.canonical_from)}`}
                              className="text-[var(--accent-primary-text)] hover:underline"
                            >
                              {tx.canonical_from}
                            </Link>
                          </td>
                          <td className="py-3 px-3 text-[var(--text-secondary)]">{tx.payment_format}</td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums">
                            ${tx.amount_paid_usd.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums">
                            {tx.raw_anomaly_score !== null ? tx.raw_anomaly_score.toFixed(4) : "—"}
                          </td>
                          <td className="py-3 px-3">
                            <RiskIndicator
                              tier={riskTierFromNumeric(tx.composite_risk_score)}
                              score={tx.composite_risk_score}
                            />
                          </td>
                          <td className="py-3 pl-3 text-right">
                            <Link
                              href={`/transactions?search=${encodeURIComponent(tx.canonical_from)}`}
                              className={buttonVariants({ variant: "ghost", size: "sm" })}
                            >
                              Inspect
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

          {/* Section 8B — Recent Alerts Stream */}
          <SurfacePanel>
            <PanelHeader className="items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Bell className="h-[18px] w-[18px] mt-0.5 text-[var(--status-danger)]" aria-hidden="true" />
                <div>
                  <PanelTitle>Recent Alerts</PanelTitle>
                  <p className="text-[14px] text-[var(--text-secondary)] mt-0.5">
                    Latest suspicious activity indicators awaiting human review
                  </p>
                </div>
              </div>
              <Link
                href="/alerts"
                className={buttonVariants({ variant: "outline", size: "sm", className: "shrink-0" })}
              >
                View All Alerts
                <ArrowRight className="h-4 w-4" />
              </Link>
            </PanelHeader>
            <PanelBody className="space-y-4">
              {alertsQuery.isLoading ? (
                <SkeletonList items={4} />
              ) : alerts.length === 0 ? (
                <EmptyState
                  icon={Bell}
                  title="No suspicious alerts yet"
                  description="Start Replay above or on the Transactions page to evaluate incoming activity."
                />
              ) : (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {alerts.map((al) => {
                    const summaryCopy = formatAlertSummary(al.trigger_reason);
                    return (
                      <div
                        key={al.id}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <RiskIndicator tier={al.severity} score={al.composite_risk_score} />
                            <span className="text-[14px] font-medium text-[var(--text-primary)]">
                              {summaryCopy.headline}
                            </span>
                            <Badge tone="neutral" showIcon={false} className="capitalize">
                              {al.status.replace("_", " ")}
                            </Badge>
                          </div>
                          <p className="text-[13px] text-[var(--text-secondary)] truncate">
                            Account:{" "}
                            <Link
                              href={`/accounts?search=${encodeURIComponent(al.canonical_account_id)}`}
                              className="font-mono text-[var(--accent-primary-text)] hover:underline"
                            >
                              {al.canonical_account_id}
                            </Link>{" "}
                            · {summaryCopy.detail}
                          </p>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          {al.amount_paid_usd !== null && (
                            <span className="font-mono text-[14px] font-semibold tabular-nums text-[var(--text-primary)]">
                              ${al.amount_paid_usd.toLocaleString(undefined, { maximumFractionDigits: 2 })} USD
                            </span>
                          )}
                          <Link
                            href={`/alerts?alert=${encodeURIComponent(al.id)}`}
                            className={buttonVariants({ variant: "outline", size: "sm" })}
                          >
                            Review
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </PanelBody>
          </SurfacePanel>
        </div>
      )}
    </CommandCenterShell>
  );
}
