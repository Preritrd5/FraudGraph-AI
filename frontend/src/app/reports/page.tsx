"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BriefcaseBusiness,
  Download,
  ExternalLink,
  FileChartColumn,
  FileCheck2,
  FlaskConical,
} from "lucide-react";
import { CommandCenterShell } from "@/components/layout/CommandCenterShell";
import { useTheme } from "@/components/providers/AppProviders";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonVariants } from "@/components/ui/Button";
import { EmptyState, ErrorState, useToast } from "@/components/ui/FeedbackStates";
import { PageLoader, RefreshIndicator, SkeletonCard, SkeletonList } from "@/components/shared/loading";
import {
  PanelBody,
  PanelHeader,
  PanelTitle,
  SurfacePanel,
} from "@/components/ui/SurfacePanel";
import { usePlatformRealtime } from "@/hooks/usePlatformRealtime";
import { platformApi } from "@/lib/api/platform";

function ReportsHubContent() {
  const searchParams = useSearchParams();
  const { user } = useTheme();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();
  usePlatformRealtime(Boolean(user), user?.id ?? null);

  const [selectedCaseOverride, setSelectedCaseOverride] = useState<string | null>(
    searchParams.get("case")
  );
  const [pendingFormat, setPendingFormat] = useState<"pdf" | "markdown" | "json" | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const casesQuery = useQuery({
    queryKey: ["cases", "reports-hub", user?.id],
    queryFn: () => platformApi.listCases({ page: 1, page_size: 40 }),
    enabled: Boolean(user),
  });

  const mlCompareQuery = useQuery({
    queryKey: ["ml", "compare", "reports-hub", user?.id],
    queryFn: () => platformApi.compareExperiments(),
    enabled: Boolean(user),
  });

  const cases = casesQuery.data?.items ?? [];
  const activeCaseId = selectedCaseOverride ?? cases[0]?.id ?? null;

  const caseDetailQuery = useQuery({
    queryKey: ["cases", "detail", activeCaseId],
    queryFn: () => platformApi.getCaseDetail(activeCaseId!),
    enabled: Boolean(user && activeCaseId),
  });

  const generateReportMutation = useMutation({
    mutationFn: (fmt: "pdf" | "markdown" | "json") => {
      setPendingFormat(fmt);
      return platformApi.generateCaseReport(activeCaseId!, fmt);
    },
    onSettled: () => setPendingFormat(null),
    onSuccess: (rep) => {
      void queryClient.invalidateQueries({ queryKey: ["cases", "detail", activeCaseId] });
      pushToast({
        title: `${rep.format.toUpperCase()} Report v${rep.report_version} generated`,
        description: `Stored cleanly in Supabase Storage (${rep.file_size_bytes ?? 0} bytes).`,
        tone: "positive",
      });
    },
    onError: (err) => {
      pushToast({
        title: "Report generation failed",
        description: err instanceof Error ? err.message : "Error",
        tone: "danger",
      });
    },
  });

  const downloadReport = async (reportId: string) => {
    if (!activeCaseId || downloadingId) return;
    setDownloadingId(reportId);
    try {
      const res = await platformApi.getReportDownloadUrl(activeCaseId, reportId);
      window.open(res.signed_url, "_blank", "noopener,noreferrer");
    } catch (err) {
      pushToast({
        title: "Signed download failed",
        description: err instanceof Error ? err.message : "Storage error",
        tone: "danger",
      });
    } finally {
      setDownloadingId(null);
    }
  };

  const models = useMemo(
    () => mlCompareQuery.data?.models ?? [],
    [mlCompareQuery.data?.models]
  );

  const exportEvaluationCsv = () => {
    if (models.length === 0) {
      pushToast({
        title: "No evaluation metrics loaded",
        description: "Complete an ML training run first.",
        tone: "info",
      });
      return;
    }
    const headers = [
      "model_id",
      "name",
      "version_tag",
      "algorithm",
      "feature_tier",
      "is_active",
      "test_average_precision",
      "test_precision",
      "test_recall",
      "test_f1",
      "test_fpr",
      "test_p500",
      "train_runtime_sec",
    ];
    const rows = models.map((m) => {
      const ev = m.evaluations.test;
      return [
        m.model_id,
        `"${m.name.replace(/"/g, '""')}"`,
        m.version_tag,
        m.algorithm,
        m.feature_tier,
        m.is_active,
        ev ? ev.average_precision.toFixed(6) : "",
        ev ? ev.precision_score.toFixed(6) : "",
        ev ? ev.recall_score.toFixed(6) : "",
        ev ? ev.f1_score.toFixed(6) : "",
        ev ? ev.fpr.toFixed(6) : "",
        ev?.precision_at_k?.["500"] !== undefined
          ? ev.precision_at_k["500"].toFixed(6)
          : "",
        m.train_runtime_sec ?? "",
      ].join(",");
    });
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "fraudgraph_model_evaluation_benchmarks.csv";
    a.click();
    URL.revokeObjectURL(url);
    pushToast({
      title: "Scientific benchmark CSV exported",
      description: `${models.length} model evaluations included.`,
      tone: "positive",
    });
  };

  const detail = caseDetailQuery.data;

  return (
    <CommandCenterShell
      pageTitle="Reports"
      subtitle="Generate, audit SHA-256 integrity, and download owner-isolated investigation reports and scientific benchmarks."
      breadcrumbs={[{ label: "Workspace", href: "/dashboard" }, { label: "Reports" }]}
      fullWidth
      headerActions={
        <Link
          href="/investigations"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <BriefcaseBusiness className="h-3.5 w-3.5" />
          Investigation Cases
        </Link>
      }
    >
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Investigation Case Selector */}
        <SurfacePanel className="xl:col-span-4">
          <PanelHeader>
            <PanelTitle>Investigation Dossiers ({cases.length})</PanelTitle>
          </PanelHeader>
          <PanelBody className="space-y-2.5">
            {casesQuery.isLoading ? (
              <SkeletonList items={4} />
            ) : casesQuery.isError ? (
              <ErrorState
                title="Unable to load cases"
                message="Check backend connectivity."
                onRetry={() => void casesQuery.refetch()}
              />
            ) : cases.length === 0 ? (
              <EmptyState
                icon={BriefcaseBusiness}
                title="No investigation cases yet"
                description="Create an investigation case under Investigation Cases to generate persisted PDF/Markdown/JSON reports."
                action={
                  <Link
                    href="/investigations"
                    className={buttonVariants({ variant: "primary", size: "sm" })}
                  >
                    Open Investigation Cases
                  </Link>
                }
              />
            ) : (
              <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                {cases.map((c) => {
                  const selected = c.id === activeCaseId;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedCaseOverride(c.id)}
                      className={`w-full text-left rounded-[8px] border p-3 transition-colors cursor-pointer ${
                        selected
                          ? "border-[var(--accent-primary)] bg-[var(--nav-active-bg)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-secondary)] hover:bg-[var(--nav-hover-bg)]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[13px] font-semibold text-[var(--accent-primary-text)]">
                          {c.case_number}
                        </span>
                        <Badge tone="neutral">{c.status}</Badge>
                      </div>
                      <p className="mt-1 text-[14px] font-medium text-[var(--text-primary)] truncate">
                        {c.title}
                      </p>
                      <p className="mt-1 text-[12px] text-[var(--text-muted)]">
                        {c.evidence_count ?? 0} evidence · {c.notes_count ?? 0} notes
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </PanelBody>
        </SurfacePanel>

        {/* Right: Report Generation & Version History + Scientific Benchmark Export */}
        <div className="xl:col-span-8 space-y-6">
          <SurfacePanel>
            <PanelHeader>
              <div className="flex items-center gap-2">
                <FileChartColumn
                  className="h-[18px] w-[18px] text-[var(--accent-primary-text)]"
                  aria-hidden="true"
                />
                <div>
                  <PanelTitle>
                    {detail
                      ? `Persisted Case Reports — ${detail.case_number}`
                      : "Investigation Case Reports"}
                  </PanelTitle>
                  <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
                    Reports bundle verified case metadata, linked transactions, XAI summaries, notes, and SHA-256 digests.
                  </p>
                </div>
              </div>
              {activeCaseId && (
                <div className="flex flex-wrap items-center gap-2">
                  <RefreshIndicator
                    active={caseDetailQuery.isFetching && !caseDetailQuery.isLoading}
                    label="Updating reports..."
                  />
                  <Button
                    size="sm"
                    variant="primary"
                    loading={pendingFormat === "pdf"}
                    disabled={generateReportMutation.isPending}
                    onClick={() => generateReportMutation.mutate("pdf")}
                  >
                    {pendingFormat === "pdf" ? "Generating report..." : "Generate PDF"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    loading={pendingFormat === "markdown"}
                    disabled={generateReportMutation.isPending}
                    onClick={() => generateReportMutation.mutate("markdown")}
                  >
                    {pendingFormat === "markdown" ? "Generating..." : "Markdown"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    loading={pendingFormat === "json"}
                    disabled={generateReportMutation.isPending}
                    onClick={() => generateReportMutation.mutate("json")}
                  >
                    {pendingFormat === "json" ? "Generating..." : "JSON"}
                  </Button>
                  <Link
                    href={`/investigations?case=${encodeURIComponent(activeCaseId)}`}
                    className={buttonVariants({ variant: "ghost", size: "sm" })}
                  >
                    Open Dossier
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}
            </PanelHeader>
            <PanelBody className="space-y-3">
              {!activeCaseId ? (
                <EmptyState
                  icon={FileCheck2}
                  title="Select or create an investigation case"
                  description="Only real persisted case dossiers can generate auditable investigation reports."
                />
              ) : caseDetailQuery.isLoading ? (
                <SkeletonList items={3} />
              ) : !detail ? (
                <ErrorState
                  title="Unable to load case reports"
                  message="Could not fetch selected dossier."
                  onRetry={() => void caseDetailQuery.refetch()}
                />
              ) : detail.reports.length === 0 ? (
                <EmptyState
                  icon={FileCheck2}
                  title="No generated reports persisted for this case yet"
                  description="Use Generate PDF, Markdown, or JSON above to persist an auditable report to Supabase Storage."
                />
              ) : (
                <div className="space-y-2.5">
                  {detail.reports.map((rep) => (
                    <div
                      key={rep.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3.5"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 font-mono">
                          <Badge tone="positive" showIcon={false}>
                            {rep.format.toUpperCase()} v{rep.report_version}
                          </Badge>
                          <span className="text-[13px] text-[var(--text-muted)]">
                            {rep.file_size_bytes
                              ? `${rep.file_size_bytes.toLocaleString()} bytes`
                              : ""}{" "}
                            | {rep.created_at.slice(0, 19)}Z
                          </span>
                        </div>
                        {rep.file_sha256 && (
                          <p className="font-mono text-[12px] text-[var(--text-muted)] break-all">
                            SHA-256: {rep.file_sha256}
                          </p>
                        )}
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        loading={downloadingId === rep.id}
                        onClick={() => void downloadReport(rep.id)}
                      >
                        {downloadingId !== rep.id && <Download className="h-3.5 w-3.5" />}
                        {downloadingId === rep.id ? "Preparing download..." : "Signed Download"}
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </PanelBody>
          </SurfacePanel>

          {/* Scientific Model Evaluation Export */}
          <SurfacePanel>
            <PanelHeader>
              <div className="flex items-center gap-2">
                <FlaskConical
                  className="h-[18px] w-[18px] text-[var(--accent-secondary-text)]"
                  aria-hidden="true"
                />
                <div>
                  <PanelTitle>Scientific Model Evaluation Exports</PanelTitle>
                  <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
                    Export benchmark tables from held-out IBM AML HI-Small evaluation runs.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href="/evaluation"
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Open Model Evaluation
                </Link>
                <Button
                  size="sm"
                  variant="primary"
                  disabled={models.length === 0}
                  onClick={exportEvaluationCsv}
                >
                  <Download className="h-3.5 w-3.5" />
                  Export Benchmarks CSV
                </Button>
              </div>
            </PanelHeader>
            <PanelBody>
              {mlCompareQuery.isLoading ? (
                <SkeletonCard lines={1} showAction={false} />
              ) : (
                <p className="text-[14px] text-[var(--text-secondary)]">
                  {models.length} completed ML evaluation runs available ({models.filter((m) => m.is_active).map((m) => m.version_tag).join(", ") || "active model ready"}).
                </p>
              )}
            </PanelBody>
          </SurfacePanel>
        </div>
      </div>
    </CommandCenterShell>
  );
}

export default function ReportsPage() {
  return (
    <Suspense fallback={<PageLoader message="Loading Reports Workspace..." />}>
      <ReportsHubContent />
    </Suspense>
  );
}
