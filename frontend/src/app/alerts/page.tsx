"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  Briefcase,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FolderPlus,
  Radio,
  ShieldCheck,
} from "lucide-react";
import { CommandCenterShell } from "@/components/layout/CommandCenterShell";
import { useTheme } from "@/components/providers/AppProviders";
import { useAssistantPageContext } from "@/components/ai/AssistantProvider";
import { PanelBody, PanelHeader, PanelTitle, SurfacePanel } from "@/components/ui/SurfacePanel";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/Input";
import { RiskIndicator } from "@/components/ui/RiskIndicator";
import { Dialog, DialogContent, DrawerContent } from "@/components/ui/ModalAndDrawer";
import { EmptyState, ErrorState, useToast } from "@/components/ui/FeedbackStates";
import { PageLoader, RefreshIndicator, SkeletonCard, SkeletonList, SkeletonTable } from "@/components/shared/loading";
import { ExplainabilityWorkbench } from "@/components/xai/ExplainabilityWorkbench";
import { usePlatformRealtime } from "@/hooks/usePlatformRealtime";
import { platformApi } from "@/lib/api/platform";

const VERDICT_OPTIONS = [
  { value: "suspicious_further_investigation", label: "Suspicious — Further Investigation Required" },
  { value: "under_review", label: "Under Review" },
  { value: "inconclusive", label: "Inconclusive / Boundary Hold" },
  { value: "no_suspicious_evidence", label: "No Suspicious Evidence Established" },
  { value: "confirmed_suspicious", label: "Confirmed Suspicious (Escalate)" },
  { value: "false_positive", label: "False Positive (Dismiss)" },
  { value: "review_completed", label: "Review Completed" },
] as const;

function SuspiciousAlertsContent() {
  const { user } = useTheme();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();
  const realtime = usePlatformRealtime(Boolean(user), user?.id ?? null);

  const urlAlertId = searchParams.get("alert");
  const [page, setPage] = useState(1);
  const [severity, setSeverity] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [uncertainOnly, setUncertainOnly] = useState(false);
  const [selectedAlertId, setSelectedAlertId] = useState<string | null>(urlAlertId);
  const [prevUrlAlert, setPrevUrlAlert] = useState<string | null>(urlAlertId);

  if (prevUrlAlert !== urlAlertId) {
    setPrevUrlAlert(urlAlertId);
    if (urlAlertId) setSelectedAlertId(urlAlertId);
  }

  useAssistantPageContext(
    selectedAlertId
      ? {
          context_type: "alert",
          context_id: selectedAlertId,
          label: `Alert ${selectedAlertId.slice(0, 8)}`,
          route: "/alerts",
        }
      : {
          context_type: "alerts",
          label: "Fraud Alerts Queue",
          route: "/alerts",
        }
  );

  // Human Review form state
  const [verdict, setVerdict] = useState<string>("suspicious_further_investigation");
  const [rationale, setRationale] = useState("");
  const [linkCaseId, setLinkCaseId] = useState("");

  // Escalate to New Case Modal
  const [newCaseOpen, setNewCaseOpen] = useState(false);
  const [caseTitle, setCaseTitle] = useState("");
  const [caseObjective, setCaseObjective] = useState("");
  const [casePriority, setCasePriority] = useState<"Low" | "Medium" | "High" | "Critical">("High");

  const alertsQuery = useQuery({
    queryKey: ["alerts", "inbox", page, severity, statusFilter, uncertainOnly],
    queryFn: () =>
      platformApi.listAlerts({
        page,
        page_size: 20,
        severity: severity || undefined,
        status: statusFilter || undefined,
        uncertain_only: uncertainOnly,
      }),
    enabled: Boolean(user),
    placeholderData: keepPreviousData,
  });

  const detailQuery = useQuery({
    queryKey: ["alerts", "detail", selectedAlertId],
    queryFn: () => platformApi.getAlertDetail(selectedAlertId!),
    enabled: Boolean(selectedAlertId),
  });

  const myCasesQuery = useQuery({
    queryKey: ["cases", "selector", user?.id],
    queryFn: () => platformApi.listCases({ page: 1, page_size: 50 }),
    enabled: Boolean(user && selectedAlertId),
  });

  const reviewMutation = useMutation({
    mutationFn: () =>
      platformApi.reviewAlert(selectedAlertId!, {
        verdict,
        rationale: rationale.trim() || undefined,
        linked_case_id: linkCaseId || null,
      }),
    onSuccess: (res) => {
      setRationale("");
      void queryClient.invalidateQueries({ queryKey: ["alerts"] });
      void queryClient.invalidateQueries({ queryKey: ["cases"] });
      pushToast({
        title: "Human review persisted",
        description: `Alert status updated cleanly to '${res.status}'. Original ML score preserved.`,
        tone: "positive",
      });
    },
    onError: (err) =>
      pushToast({
        title: "Review submission failed",
        description: err instanceof Error ? err.message : "Error",
        tone: "danger",
      }),
  });

  const createCaseMutation = useMutation({
    mutationFn: () => {
      const det = detailQuery.data as Record<string, unknown> | undefined;
      return platformApi.createCase({
        title: caseTitle.trim() || `Alert ${String(selectedAlertId).slice(0, 8)} Triage Investigation`,
        objective: caseObjective.trim() || "Review model anomaly evidence, network neighborhood, and counterparty flows.",
        priority: casePriority,
        primary_account_id: det?.account_id ? String(det.account_id) : null,
        source_alert_id: selectedAlertId,
        linked_transaction_ids: det?.transaction_id ? [String(det.transaction_id)] : [],
      });
    },
    onSuccess: (created) => {
      setNewCaseOpen(false);
      setCaseTitle("");
      setCaseObjective("");
      void queryClient.invalidateQueries({ queryKey: ["cases"] });
      void queryClient.invalidateQueries({ queryKey: ["alerts"] });
      pushToast({
        title: `Case ${created.case_number} created`,
        description: "Alert, primary account, and flagged transaction linked.",
        tone: "positive",
      });
      router.push(`/investigations?case=${created.id}`);
    },
    onError: (err) =>
      pushToast({
        title: "Case creation failed",
        description: err instanceof Error ? err.message : "Error",
        tone: "danger",
      }),
  });

  const detail = detailQuery.data as Record<string, unknown> | undefined;
  const reviews = (detail?.reviews as Array<Record<string, unknown>> | undefined) ?? [];
  const linkedCases = (detail?.linked_cases as Array<Record<string, unknown>> | undefined) ?? [];

  return (
    <CommandCenterShell
      pageTitle="Fraud Alerts"
      subtitle="Review anomalous transactions, inspect explanation evidence, and record analyst decisions."
      breadcrumbs={[{ label: "Workspace", href: "/dashboard" }, { label: "Fraud Alerts" }]}
      headerActions={
        <Badge tone={realtime.status === "subscribed" ? "positive" : "warning"}>
          <Radio className="h-3.5 w-3.5" aria-hidden="true" />
          {realtime.status === "subscribed" ? "Realtime Connected" : "Realtime Standby"}
        </Badge>
      }
    >
      <SurfacePanel>
        <PanelHeader>
          <div className="flex flex-wrap items-center gap-3">
            <PanelTitle>Alert Review Queue ({(alertsQuery.data?.total ?? 0).toLocaleString()})</PanelTitle>
            <RefreshIndicator
              active={alertsQuery.isFetching && !alertsQuery.isLoading}
              label="Updating alerts..."
            />
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Filter by severity"
              value={severity}
              onChange={(e) => {
                setSeverity(e.target.value);
                setPage(1);
              }}
              className="h-11 rounded-[8px] border border-[var(--border-interactive)] bg-[var(--bg-secondary)] px-3.5 text-[15px] text-[var(--text-primary)]"
            >
              <option value="">All Severities</option>
              {["Critical", "High", "Medium", "Low"].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <select
              aria-label="Filter by alert status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="h-11 rounded-[8px] border border-[var(--border-interactive)] bg-[var(--bg-secondary)] px-3.5 text-[15px] text-[var(--text-primary)]"
            >
              <option value="">All Statuses</option>
              {["new", "acknowledged", "under_review", "escalated", "dismissed"].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <label className="inline-flex h-11 items-center gap-2.5 rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] px-3.5 text-[14px] text-[var(--text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={uncertainOnly}
                onChange={(e) => {
                  setUncertainOnly(e.target.checked);
                  setPage(1);
                }}
              />
              Borderline Cases Only
            </label>
          </div>
        </PanelHeader>
        <PanelBody className="space-y-3">
          {alertsQuery.isLoading && !alertsQuery.data ? (
            <SkeletonTable rows={8} columns={6} />
          ) : alertsQuery.isError && !alertsQuery.data ? (
            <ErrorState
              title="Failed to load alerts"
              message={alertsQuery.error instanceof Error ? alertsQuery.error.message : "Error"}
              onRetry={() => void alertsQuery.refetch()}
            />
          ) : (alertsQuery.data?.items.length ?? 0) === 0 ? (
            <EmptyState
              icon={Bell}
              title="No matching alerts"
              description="Adjust filters or start Historical Transaction Replay on the Transaction Monitor."
            />
          ) : (
            <>
              <div className="overflow-x-auto rounded-[12px] border border-[var(--border-primary)]">
                <table className="w-full text-left">
                  <thead className="bg-[var(--bg-secondary)] border-b border-[var(--border-primary)] text-[13px] font-semibold text-[var(--text-secondary)]">
                    <tr>
                      <th className="h-12 px-4">Severity / Risk Index</th>
                      <th className="h-12 px-4">Account</th>
                      <th className="h-12 px-4">Trigger Summary</th>
                      <th className="h-12 px-4 text-right">Amount (USD)</th>
                      <th className="h-12 px-4">Status</th>
                      <th className="h-12 px-4 text-right">Review</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] bg-[var(--bg-surface)] text-[14px]">
                    {alertsQuery.data?.items.map((al) => (
                      <tr key={al.id} className="hover:bg-[var(--nav-hover-bg)]">
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <RiskIndicator tier={al.severity} score={al.composite_risk_score} />
                            {al.is_uncertain_boundary && (
                              <Badge tone="warning" showIcon={false}>Boundary</Badge>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 font-mono">
                          <Link
                            href={`/accounts?search=${encodeURIComponent(al.canonical_account_id)}`}
                            className="text-[var(--accent-primary-text)] hover:underline"
                          >
                            {al.canonical_account_id}
                          </Link>
                        </td>
                        <td className="px-4 py-3.5 max-w-md truncate text-[var(--text-secondary)]">
                          {al.trigger_reason}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                          {al.amount_paid_usd !== null
                            ? `$${al.amount_paid_usd.toLocaleString(undefined, { maximumFractionDigits: 2 })}`
                            : "—"}
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge tone="neutral">{al.status}</Badge>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <Button variant="outline" size="sm" onClick={() => setSelectedAlertId(al.id)}>
                            XAI &amp; Verify
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between text-[13px] text-[var(--text-secondary)]">
                <span className="font-mono">
                  Page {page} | {(alertsQuery.data?.total ?? 0).toLocaleString()} alerts
                </span>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                    <ChevronLeft className="h-3.5 w-3.5" /> Prev
                  </Button>
                  <Button variant="outline" size="sm" disabled={!alertsQuery.data?.has_next} onClick={() => setPage((p) => p + 1)}>
                    Next <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </PanelBody>
      </SurfacePanel>

      {/* Complete Explainable AI & Human Review Drawer */}
      <Dialog open={Boolean(selectedAlertId)} onOpenChange={(open) => !open && setSelectedAlertId(null)}>
        <DrawerContent
          side="right"
          className="max-w-3xl"
          title="Alert Explainable AI & Human Verification"
          description="Three-layer mathematical explanation and persistent analyst verification workflow."
        >
          {detailQuery.isLoading ? (
            <div className="space-y-4">
              <SkeletonCard lines={2} />
              <SkeletonList items={3} />
            </div>
          ) : detailQuery.isError ? (
            <ErrorState
              title="Unable to load alert dossier"
              message={detailQuery.error instanceof Error ? detailQuery.error.message : "Failed to load alert details."}
              onRetry={() => void detailQuery.refetch()}
            />
          ) : !detail ? (
            <EmptyState icon={Bell} title="Alert details unavailable" description="Select an alert from the inbox." />
          ) : (
            <div className="space-y-5 text-[14px] pb-6">
              {/* Alert Overview Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-elevated)] p-3.5">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <RiskIndicator
                      tier={String(detail.severity)}
                      score={Number(detail.composite_risk_score ?? 0)}
                    />
                    <Badge tone="neutral">{String(detail.status)}</Badge>
                    <span className="font-mono text-[13px] text-[var(--text-secondary)]">
                      {String(detail.canonical_account_id)}
                    </span>
                  </div>
                  <p className="text-[var(--text-secondary)]">{String(detail.trigger_reason)}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/accounts?id=${encodeURIComponent(String(detail.account_id))}`}
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    Account Profile
                  </Link>
                  <Link
                    href={`/graph?seed=${encodeURIComponent(String(detail.account_id))}`}
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    2D/3D Graph
                  </Link>
                  {Boolean(detail.transaction_id) && (
                    <Link
                      href={`/explainability?tx=${encodeURIComponent(String(detail.transaction_id))}&alert=${encodeURIComponent(String(detail.id))}`}
                      className={buttonVariants({ variant: "outline", size: "sm" })}
                    >
                      Explainable AI View
                    </Link>
                  )}
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setCaseTitle(`Investigation: ${String(detail.canonical_account_id)} Alert`);
                      setNewCaseOpen(true);
                    }}
                  >
                    <FolderPlus className="h-3.5 w-3.5" /> Open Investigation Case
                  </Button>
                </div>
              </div>

              {/* Linked Cases Notice */}
              {linkedCases.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-surface)] px-3 py-2">
                  <Briefcase className="h-3.5 w-3.5 text-[var(--accent-primary-text)]" />
                  <span className="font-medium text-[var(--text-primary)]">Linked Cases:</span>
                  {linkedCases.map((c) => (
                    <Link
                      key={String(c.id)}
                      href={`/investigations?case=${String(c.id)}`}
                      className="font-mono text-[11px] text-[var(--accent-primary-text)] hover:underline"
                    >
                      {String(c.case_number)} ({String(c.status)})
                    </Link>
                  ))}
                </div>
              )}

              {/* Genuine 3-Layer Explainable AI Component */}
              {detail.transaction_id ? (
                <ExplainabilityWorkbench transactionId={String(detail.transaction_id)} compact />
              ) : (
                <EmptyState
                  icon={Bell}
                  title="No transaction linked"
                  description="This alert is account-scoped without a single transaction reference."
                />
              )}

              {/* Human Verification Form */}
              <div className="rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-elevated)] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-[15px] font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 text-[var(--status-positive)]" />
                    Human Verification Verdict
                  </h3>
                  <span className="text-[13px] text-[var(--text-muted)]">
                    Never mutates original OCSVM scores or dataset ground-truth labels
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1.5">
                    <span className="text-[13px] font-medium text-[var(--text-secondary)]">Verification Outcome</span>
                    <select
                      aria-label="Human verification outcome"
                      value={verdict}
                      onChange={(e) => setVerdict(e.target.value)}
                      className="h-11 w-full rounded-[8px] border border-[var(--border-interactive)] bg-[var(--bg-surface)] px-3 text-[14px] text-[var(--text-primary)]"
                    >
                      {VERDICT_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1.5">
                    <span className="text-[13px] font-medium text-[var(--text-secondary)]">Link Investigation Case (Optional)</span>
                    <select
                      aria-label="Link existing investigation case"
                      value={linkCaseId}
                      onChange={(e) => setLinkCaseId(e.target.value)}
                      className="h-11 w-full rounded-[8px] border border-[var(--border-interactive)] bg-[var(--bg-surface)] px-3 text-[14px] text-[var(--text-primary)]"
                    >
                      <option value="">None (Alert triage only)</option>
                      {myCasesQuery.data?.items.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.case_number} — {c.title.slice(0, 42)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="block space-y-1.5">
                  <span className="text-[13px] font-medium text-[var(--text-secondary)]">Analyst Review Rationale &amp; Evidence Reference Notes</span>
                  <textarea
                    rows={3}
                    value={rationale}
                    onChange={(e) => setRationale(e.target.value)}
                    placeholder="Document statistical/sensitivity/graph evidence examined before disposition..."
                    className="w-full rounded-[8px] border border-[var(--border-interactive)] bg-[var(--bg-surface)] p-2.5 text-[14px] text-[var(--text-primary)]"
                  />
                </label>

                <div className="flex justify-end">
                  <Button
                    variant="primary"
                    size="sm"
                    loading={reviewMutation.isPending}
                    onClick={() => reviewMutation.mutate()}
                  >
                    {!reviewMutation.isPending && <CheckCircle2 className="h-3.5 w-3.5" />}
                    {reviewMutation.isPending ? "Recording Review..." : "Submit Human Review"}
                  </Button>
                </div>
              </div>

              {/* Chronological Human Review History */}
              <div className="space-y-2">
                <h4 className="font-semibold uppercase tracking-[0.04em] text-[12px] text-[var(--text-secondary)]">
                  Human Review History ({reviews.length})
                </h4>
                {reviews.length === 0 ? (
                  <p className="text-[13px] text-[var(--text-muted)]">No analyst reviews recorded on this alert yet.</p>
                ) : (
                  <div className="space-y-2">
                    {reviews.map((rv) => (
                      <div
                        key={String(rv.id)}
                        className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-1"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[13px]">
                          <Badge tone="neutral">{String(rv.verdict)}</Badge>
                          <span className="text-[var(--text-muted)]">
                            {String(rv.previous_alert_status ?? "")} → {String(rv.next_alert_status ?? "")} | {String(rv.created_at).slice(0, 19)}
                          </span>
                        </div>
                        {Boolean(rv.rationale) && (
                          <p className="text-[14px] text-[var(--text-primary)]">{String(rv.rationale)}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </DrawerContent>
      </Dialog>

      {/* Create Case from Alert Dialog */}
      <Dialog open={newCaseOpen} onOpenChange={setNewCaseOpen}>
        <DialogContent
          title="Escalate Alert to Investigation Case"
          description="Creates an owner-isolated investigation dossier pre-linked to this alert, account, and transaction."
        >
          <div className="space-y-3.5 text-[14px]">
            <label className="block space-y-1.5">
              <span className="text-[13px] font-medium text-[var(--text-secondary)]">Case Title</span>
              <Input value={caseTitle} onChange={(e) => setCaseTitle(e.target.value)} />
            </label>
            <label className="block space-y-1.5">
              <span className="text-[13px] font-medium text-[var(--text-secondary)]">Priority</span>
              <select
                value={casePriority}
                onChange={(e) => setCasePriority(e.target.value as "Low" | "Medium" | "High" | "Critical")}
                className="h-11 w-full rounded-[8px] border border-[var(--border-interactive)] bg-[var(--bg-secondary)] px-3 text-[15px] text-[var(--text-primary)]"
              >
                {["Low", "Medium", "High", "Critical"].map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-1.5">
              <span className="text-[13px] font-medium text-[var(--text-secondary)]">Investigation Objective</span>
              <textarea
                rows={3}
                value={caseObjective}
                onChange={(e) => setCaseObjective(e.target.value)}
                placeholder="State verification goals and entities under review..."
                className="w-full rounded-[8px] border border-[var(--border-interactive)] bg-[var(--bg-elevated)] p-2.5 text-[14px] text-[var(--text-primary)]"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setNewCaseOpen(false)}>Cancel</Button>
              <Button
                variant="primary"
                size="sm"
                loading={createCaseMutation.isPending}
                onClick={() => createCaseMutation.mutate()}
              >
                {createCaseMutation.isPending ? "Creating Case..." : "Create & Open Case"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </CommandCenterShell>
  );
}

export default function SuspiciousAlertsPage() {
  return (
    <Suspense fallback={<PageLoader message="Loading Fraud Alerts..." />}>
      <SuspiciousAlertsContent />
    </Suspense>
  );
}
