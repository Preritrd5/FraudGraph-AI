"use client";

import React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  Database,
  FlaskConical,
  GitBranch,
  Layers,
} from "lucide-react";
import { useTheme } from "@/components/providers/AppProviders";
import { Badge } from "@/components/ui/Badge";
import { buttonVariants } from "@/components/ui/Button";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/FeedbackStates";
import { RefreshIndicator, SkeletonCard } from "@/components/shared/loading";
import {
  PanelBody,
  PanelHeader,
  PanelTitle,
  SurfacePanel,
} from "@/components/ui/SurfacePanel";
import { backendApi } from "@/lib/api/client";
import { platformApi } from "@/lib/api/platform";

export function DatasetManagementView() {
  const { user } = useTheme();

  const datasetsQuery = useQuery({
    queryKey: ["datasets", "ml-lab"],
    queryFn: () => backendApi.listDatasets(),
    enabled: Boolean(user),
  });

  const summaryQuery = useQuery({
    queryKey: ["analytics", "summary", user?.id],
    queryFn: () => platformApi.getAnalyticsSummary(),
    enabled: Boolean(user),
  });

  const activeDataset = datasetsQuery.data?.items?.[0];

  const datasetQualityQuery = useQuery({
    queryKey: ["datasets", "quality", activeDataset?.id],
    queryFn: () => platformApi.getDatasetQuality(activeDataset!.id),
    enabled: Boolean(activeDataset?.id),
  });

  const qSummary = (datasetQualityQuery.data?.quality_summary ?? {}) as Record<
    string,
    unknown
  >;
  const summary = summaryQuery.data;

  const formatMetric = (val: unknown, suffix = "") => {
    if (val === undefined || val === null || val === "") return "Not recorded";
    const num = Number(val);
    if (!Number.isNaN(num)) return `${num.toLocaleString()}${suffix}`;
    return `${String(val)}${suffix}`;
  };

  return (
    <div className="space-y-6">
      {/* Top Action Strip */}
      <SurfacePanel>
        <PanelHeader>
          <div className="flex items-center gap-2.5">
            <Database
              className="h-[18px] w-[18px] text-[var(--accent-primary-text)]"
              aria-hidden="true"
            />
            <div>
              <PanelTitle>
                {activeDataset?.name ?? "Registered Financial Dataset"}
              </PanelTitle>
              <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
                Provenance, quality audit, split boundaries, and feature engineering preparation
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <RefreshIndicator
              active={datasetQualityQuery.isFetching && !datasetQualityQuery.isLoading}
              label="Validating quality..."
            />
            <Badge tone="positive">
              Validation: {activeDataset?.validation_status ?? "none"}
            </Badge>
            <Badge tone="neutral">
              Processing: {activeDataset?.processing_status ?? "pending"}
            </Badge>
            <Link
              href="/ml-lab"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <FlaskConical className="h-3.5 w-3.5" />
              ML Laboratory
            </Link>
            <Link
              href="/evaluation"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Model Evaluation
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </PanelHeader>

        <PanelBody className="space-y-5">
          {datasetsQuery.isLoading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <SkeletonCard key={i} lines={1} showAction={false} />
              ))}
            </div>
          ) : datasetsQuery.isError ? (
            <ErrorState
              title="Unable to load registered datasets"
              message="Verify FastAPI and Supabase connectivity."
              onRetry={() => void datasetsQuery.refetch()}
            />
          ) : !activeDataset ? (
            <EmptyState
              icon={Database}
              title="No datasets registered"
              description="Ingest IBM AML HI-Small via the verified ingestion pipeline before training."
            />
          ) : (
            <>
              {/* Strict Distinction: Source Size vs Operational Subset vs Processed vs Scored */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4">
                  <span className="text-[12px] font-medium uppercase tracking-[0.04em] text-[var(--text-muted)] block">
                    Total Source Dataset Records
                  </span>
                  <span className="mt-1.5 block font-mono text-[22px] font-semibold tabular-nums text-[var(--text-primary)]">
                    {(
                      summary?.total_source_transactions ??
                      activeDataset.total_rows ??
                      0
                    ).toLocaleString()}
                  </span>
                  <span className="text-[12px] text-[var(--text-secondary)]">
                    Complete compiled CSV volume
                  </span>
                </div>

                <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4">
                  <span className="text-[12px] font-medium uppercase tracking-[0.04em] text-[var(--text-muted)] block">
                    Operational Analysis Subset
                  </span>
                  <span className="mt-1.5 block font-mono text-[22px] font-semibold tabular-nums text-[var(--text-primary)]">
                    {formatMetric(
                      qSummary.operational_slice_rows ??
                        summary?.monitored_transactions
                    )}
                  </span>
                  <span className="text-[12px] text-[var(--text-secondary)]">
                    Chronological evaluation slice in Supabase
                  </span>
                </div>

                <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4">
                  <span className="text-[12px] font-medium uppercase tracking-[0.04em] text-[var(--text-muted)] block">
                    Successfully Scored Records
                  </span>
                  <span className="mt-1.5 block font-mono text-[22px] font-semibold tabular-nums text-[var(--accent-primary-text)]">
                    {(summary?.scored_transactions ?? 0).toLocaleString()}
                  </span>
                  <span className="text-[12px] text-[var(--text-secondary)]">
                    {(summary?.suspicious_transactions ?? 0).toLocaleString()}{" "}
                    flagged indicators
                  </span>
                </div>

                <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4">
                  <span className="text-[12px] font-medium uppercase tracking-[0.04em] text-[var(--text-muted)] block">
                    Unique Monitored Accounts
                  </span>
                  <span className="mt-1.5 block font-mono text-[22px] font-semibold tabular-nums text-[var(--text-primary)]">
                    {formatMetric(
                      qSummary.unique_accounts_full ?? summary?.total_accounts
                    )}
                  </span>
                  <span className="text-[12px] text-[var(--text-secondary)]">
                    Illicit rate:{" "}
                    {qSummary.illicit_rate_full !== undefined
                      ? `${(Number(qSummary.illicit_rate_full) * 100).toFixed(3)}%`
                      : "N/A"}
                  </span>
                </div>
              </div>

              {/* Dataset Provenance & Data Quality Verification */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <GitBranch
                      className="h-4 w-4 text-[var(--accent-primary-text)]"
                      aria-hidden="true"
                    />
                    <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
                      Validation &amp; Provenance Metadata
                    </h3>
                  </div>
                  <dl className="grid grid-cols-2 gap-3 text-[13px]">
                    <div>
                      <dt className="text-[var(--text-muted)]">Source Type</dt>
                      <dd className="font-mono text-[var(--text-primary)] mt-0.5">
                        {activeDataset.source_type}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-muted)]">Created (UTC)</dt>
                      <dd className="font-mono text-[var(--text-primary)] mt-0.5">
                        {activeDataset.created_at.slice(0, 19)}Z
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-muted)]">Missing Values</dt>
                      <dd className="font-mono text-[var(--text-primary)] mt-0.5">
                        {datasetQualityQuery.isLoading ? (
                          <Skeleton className="h-4 w-20 mt-1" />
                        ) : (
                          formatMetric(qSummary.missing_values_count)
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-muted)]">Duplicate Rows Removed</dt>
                      <dd className="font-mono text-[var(--text-primary)] mt-0.5">
                        {datasetQualityQuery.isLoading ? (
                          <Skeleton className="h-4 w-20 mt-1" />
                        ) : (
                          formatMetric(qSummary.duplicate_rows_count)
                        )}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <Layers
                      className="h-4 w-4 text-[var(--accent-secondary-text)]"
                      aria-hidden="true"
                    />
                    <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
                      Split Lineage &amp; Preprocessing Pipeline
                    </h3>
                  </div>
                  <p className="text-[14px] text-[var(--text-secondary)] leading-relaxed">
                    Strict chronological 60% Train / 20% Validation / 20% Held-Out Test partitioning. FX rates, scaling transforms, and benign-only One-Class SVM fitting are computed exclusively on the Train split to prevent data leakage.
                  </p>
                  <div className="flex flex-wrap gap-2 text-[12px] font-mono">
                    <Badge tone="neutral" showIcon={false}>Tier 1: Tx &amp; FX Features</Badge>
                    <Badge tone="neutral" showIcon={false}>Tier 2: Causal Account Velocity</Badge>
                    <Badge tone="neutral" showIcon={false}>Tier 3: NetworkX Graph Metrics</Badge>
                  </div>
                </div>
              </div>

              {/* Explicit Limitations Disclosure */}
              <div className="rounded-[8px] border border-[var(--status-warning)]/30 bg-[var(--status-warning-bg)] p-4 flex items-start gap-3">
                <AlertTriangle
                  className="h-4 w-4 shrink-0 mt-0.5 text-[var(--status-warning)]"
                  aria-hidden="true"
                />
                <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">
                  Dataset Limitation Notice: IBM AML HI-Small contains simulated anti-money laundering labels, which are not synonymous with every typology of financial fraud or account takeover. Flagged records represent unsupervised boundary anomalies requiring human investigation.
                </p>
              </div>
            </>
          )}
        </PanelBody>
      </SurfacePanel>
    </div>
  );
}
