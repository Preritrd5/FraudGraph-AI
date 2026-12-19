"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Briefcase,
  Clock,
  Download,
  Edit3,
  FileCheck2,
  FileText,
  FolderOpen,
  FolderPlus,
  History,
  Network,
  Paperclip,
  Radio,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { CommandCenterShell } from "@/components/layout/CommandCenterShell";
import { useTheme } from "@/components/providers/AppProviders";
import { useAssistantPageContext } from "@/components/ai/AssistantProvider";
import { PanelBody, PanelHeader, PanelTitle, SurfacePanel } from "@/components/ui/SurfacePanel";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Input, SearchInput } from "@/components/ui/Input";
import { RiskIndicator } from "@/components/ui/RiskIndicator";
import { Dialog, DialogContent } from "@/components/ui/ModalAndDrawer";
import { EmptyState, ErrorState, useToast } from "@/components/ui/FeedbackStates";
import {
  PageLoader,
  RefreshIndicator,
  SkeletonCard,
  SkeletonList,
  SkeletonTable,
} from "@/components/shared/loading";
import { ExplainabilityWorkbench } from "@/components/xai/ExplainabilityWorkbench";
import { usePlatformRealtime } from "@/hooks/usePlatformRealtime";
import { platformApi } from "@/lib/api/platform";

const CASE_STATUSES = [
  "open",
  "under_investigation",
  "in_review",
  "pending_review",
  "escalated",
  "resolved",
  "closed_confirmed",
  "closed_false_positive",
  "archived",
] as const;

function InvestigationWorkspaceContent() {
  const { user } = useTheme();
  const searchParams = useSearchParams();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();
  const realtime = usePlatformRealtime(Boolean(user), user?.id ?? null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(searchParams.get("case"));
  const [activeTab, setActiveTab] = useState<"overview" | "evidence" | "notes" | "timeline" | "reports">("overview");
  const [selectedTxForXai, setSelectedTxForXai] = useState<string | null>(null);

  // New Case Modal State
  const [newOpen, setNewOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newObjective, setNewObjective] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newPriority, setNewPriority] = useState<"Low" | "Medium" | "High" | "Critical">("Medium");

  // Status transition dialog/input
  const [statusReason, setStatusReason] = useState("");

  // Note creation & editing state
  const [noteInput, setNoteInput] = useState("");
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteText, setEditingNoteText] = useState("");

  // Evidence upload state
  const [uploadCaption, setUploadCaption] = useState("");
  const [uploadFile, setUploadFile] = useState<File | null>(null);

  const casesQuery = useQuery({
    queryKey: ["cases", "list", search, statusFilter],
    queryFn: () =>
      platformApi.listCases({
        page: 1,
        page_size: 30,
        search: search.trim() || undefined,
        status: statusFilter || undefined,
      }),
    enabled: Boolean(user),
  });

  const cases = casesQuery.data?.items ?? [];
  const activeCaseId = selectedCaseId ?? cases[0]?.id ?? null;

  const detailQuery = useQuery({
    queryKey: ["cases", "detail", activeCaseId],
    queryFn: () => platformApi.getCaseDetail(activeCaseId!),
    enabled: Boolean(user && activeCaseId),
  });

  const detail = detailQuery.data;

  useAssistantPageContext(
    activeCaseId
      ? {
          context_type: "case",
          context_id: activeCaseId,
          label: detail?.case_number ? `Case ${detail.case_number}` : `Case ${activeCaseId.slice(0, 8)}`,
          route: "/investigations",
        }
      : {
          context_type: "investigations",
          label: "Investigation Cases",
          route: "/investigations",
        }
  );

  const createCaseMutation = useMutation({
    mutationFn: () =>
      platformApi.createCase({
        title: newTitle.trim(),
        objective: newObjective.trim() || undefined,
        description: newDesc.trim() || undefined,
        priority: newPriority,
      }),
    onSuccess: (created) => {
      setNewOpen(false);
      setNewTitle("");
      setNewObjective("");
      setNewDesc("");
      setSelectedCaseId(created.id);
      void queryClient.invalidateQueries({ queryKey: ["cases"] });
      pushToast({ title: `Case ${created.case_number} created`, tone: "positive" });
    },
    onError: (err) =>
      pushToast({
        title: "Unable to create case",
        description: err instanceof Error ? err.message : "Error",
        tone: "danger",
      }),
  });

  const transitionMutation = useMutation({
    mutationFn: (nextStatus: string) =>
      platformApi.transitionCaseStatus(activeCaseId!, nextStatus, statusReason),
    onSuccess: (res) => {
      setStatusReason("");
      void queryClient.invalidateQueries({ queryKey: ["cases"] });
      pushToast({ title: `Case transitioned to '${res.status}'`, tone: "positive" });
    },
    onError: (err) =>
      pushToast({
        title: "Transition rejected",
        description: err instanceof Error ? err.message : "Invalid transition",
        tone: "danger",
      }),
  });

  const createNoteMutation = useMutation({
    mutationFn: () => platformApi.createCaseNote(activeCaseId!, noteInput.trim()),
    onSuccess: () => {
      setNoteInput("");
      void queryClient.invalidateQueries({ queryKey: ["cases", "detail", activeCaseId] });
      pushToast({ title: "Investigator note added", tone: "positive" });
    },
    onError: (err) =>
      pushToast({
        title: "Failed to save note",
        description: err instanceof Error ? err.message : "Error",
        tone: "danger",
      }),
  });

  const updateNoteMutation = useMutation({
    mutationFn: () => platformApi.updateCaseNote(activeCaseId!, editingNoteId!, editingNoteText.trim()),
    onSuccess: () => {
      setEditingNoteId(null);
      setEditingNoteText("");
      void queryClient.invalidateQueries({ queryKey: ["cases", "detail", activeCaseId] });
      pushToast({
        title: "Note revised cleanly",
        description: "Previous note text archived inside case_note_revisions.",
        tone: "positive",
      });
    },
    onError: (err) =>
      pushToast({
        title: "Failed to update note",
        description: err instanceof Error ? err.message : "Error",
        tone: "danger",
      }),
  });

  const attachXaiMutation = useMutation({
    mutationFn: (payload: { refId: string; modelVersion?: string; caption: string; snapshot: Record<string, unknown> }) =>
      platformApi.addCaseEvidence(activeCaseId!, {
        evidence_type: "model_explanation",
        reference_id: payload.refId,
        caption: payload.caption,
        model_version: payload.modelVersion,
        snapshot_payload: payload.snapshot,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["cases", "detail", activeCaseId] });
      pushToast({ title: "XAI evidence snapshot attached", tone: "positive" });
    },
    onError: (err) =>
      pushToast({
        title: "Attachment failed",
        description: err instanceof Error ? err.message : "Already attached or unauthorized",
        tone: "warning",
      }),
  });

  const uploadEvidenceMutation = useMutation({
    mutationFn: () => {
      if (!uploadFile) throw new Error("Choose a file to upload.");
      return platformApi.uploadCaseEvidenceFile(
        activeCaseId!,
        uploadCaption.trim() || uploadFile.name,
        uploadFile
      );
    },
    onSuccess: () => {
      setUploadFile(null);
      setUploadCaption("");
      void queryClient.invalidateQueries({ queryKey: ["cases", "detail", activeCaseId] });
      pushToast({ title: "Private evidence uploaded", description: "Stored inside private Supabase Storage.", tone: "positive" });
    },
    onError: (err) =>
      pushToast({
        title: "Upload failed",
        description: err instanceof Error ? err.message : "Error",
        tone: "danger",
      }),
  });

  const removeEvidenceMutation = useMutation({
    mutationFn: (evidenceId: string) => platformApi.removeCaseEvidence(activeCaseId!, evidenceId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["cases", "detail", activeCaseId] });
      pushToast({ title: "Evidence removed from dossier", tone: "info" });
    },
  });

  const generateReportMutation = useMutation({
    mutationFn: (format: "pdf" | "markdown" | "json") =>
      platformApi.generateCaseReport(activeCaseId!, format),
    onSuccess: (rep) => {
      void queryClient.invalidateQueries({ queryKey: ["cases", "detail", activeCaseId] });
      pushToast({
        title: `${rep.format.toUpperCase()} Report v${rep.report_version} Ready`,
        description: `SHA-256 verified & archived in private Storage (${rep.file_size_bytes?.toLocaleString() ?? 0} B).`,
        tone: "positive",
      });
    },
    onError: (err) =>
      pushToast({
        title: "Report generation failed",
        description: err instanceof Error ? err.message : "Error",
        tone: "danger",
      }),
  });

  const downloadReport = async (reportId: string) => {
    try {
      const res = await platformApi.getReportDownloadUrl(activeCaseId!, reportId);
      window.open(res.signed_url, "_blank", "noopener,noreferrer");
    } catch (err) {
      pushToast({
        title: "Signed download failed",
        description: err instanceof Error ? err.message : "Error",
        tone: "danger",
      });
    }
  };

  return (
    <CommandCenterShell
      pageTitle="Investigation Cases"
      subtitle="Manage case dossiers, linked evidence, investigator notes, and PDF audit reports."
      breadcrumbs={[{ label: "Workspace", href: "/dashboard" }, { label: "Investigation Cases" }]}
      fullWidth
      headerActions={
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge tone={realtime.status === "subscribed" ? "positive" : "warning"}>
            <Radio className="h-3.5 w-3.5" aria-hidden="true" />
            {realtime.status === "subscribed" ? "Realtime Connected" : "Realtime Standby"}
          </Badge>
          <Link
            href={activeCaseId ? `/reports?case=${encodeURIComponent(activeCaseId)}` : "/reports"}
            className={buttonVariants({ variant: "outline", size: "md" })}
          >
            Reports Hub
          </Link>
          <Button variant="primary" size="md" onClick={() => setNewOpen(true)}>
            <FolderPlus className="h-4 w-4" /> New Case
          </Button>
        </div>
      }
    >
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left Rail: Cases Directory (4 cols) */}
        <SurfacePanel className="xl:col-span-4">
          <PanelHeader>
            <PanelTitle>Cases ({casesQuery.data?.total ?? 0})</PanelTitle>
            <div className="flex flex-wrap items-center gap-2">
              <SearchInput
                value={search}
                loading={casesQuery.isFetching && Boolean(search.trim())}
                onClear={() => setSearch("")}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search cases..."
                className="flex-1 min-w-[150px]"
              />
              <select
                aria-label="Filter case status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-11 rounded-[8px] border border-[var(--border-interactive)] bg-[var(--bg-secondary)] px-3.5 text-[15px] text-[var(--text-primary)]"
              >
                <option value="">All Statuses</option>
                {CASE_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
          </PanelHeader>
          <PanelBody>
            {casesQuery.isLoading ? (
              <SkeletonList items={5} />
            ) : casesQuery.isError ? (
              <ErrorState
                title="Unable to query cases"
                message={casesQuery.error instanceof Error ? casesQuery.error.message : "Error"}
                onRetry={() => void casesQuery.refetch()}
              />
            ) : cases.length === 0 ? (
              <EmptyState
                icon={FolderOpen}
                title="No investigation cases yet"
                description="Click 'New Case' above or escalate an alert from Suspicious Activity Alerts to begin a formal dossier."
                action={
                  <Button variant="primary" size="sm" onClick={() => setNewOpen(true)}>
                    Create First Case
                  </Button>
                }
              />
            ) : (
              <div className="space-y-2">
                {cases.map((c) => {
                  const active = c.id === activeCaseId;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setSelectedCaseId(c.id);
                        setSelectedTxForXai(null);
                      }}
                      className={`w-full text-left rounded-[8px] border p-3 transition-colors cursor-pointer space-y-1.5 ${
                        active
                          ? "border-[var(--accent-primary)] bg-[var(--bg-elevated)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)]/60"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[13px] font-semibold text-[var(--accent-primary-text)]">
                          {c.case_number}
                        </span>
                        <RiskIndicator tier={c.priority} compact />
                      </div>
                      <p className="text-[14px] font-medium text-[var(--text-primary)] truncate">{c.title}</p>
                      <div className="flex items-center justify-between text-[12px] text-[var(--text-muted)] font-mono">
                        <span>{c.status}</span>
                        <span>
                          {c.linked_alert_count ?? 0}A | {c.evidence_count ?? 0}E | {c.notes_count ?? 0}N
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </PanelBody>
        </SurfacePanel>

        {/* Right Workspace: Selected Case Dossier (8 cols) */}
        <div className="xl:col-span-8 space-y-4">
          {!activeCaseId ? (
            <SurfacePanel>
              <PanelBody>
                <EmptyState
                  icon={Briefcase}
                  title="Select or open a case"
                  description="Choose an existing case on the left or create a new investigation case."
                />
              </PanelBody>
            </SurfacePanel>
          ) : detailQuery.isLoading || !detail ? (
            <div className="space-y-4">
              <SkeletonCard lines={3} showAction />
              <SkeletonTable rows={4} columns={5} />
            </div>
          ) : (
            <>
              {/* Case Header & Lifecycle Transitions */}
              <SurfacePanel>
                <PanelBody className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-[13px] font-semibold text-[var(--accent-primary-text)]">
                          {detail.case_number}
                        </span>
                        <Badge tone="neutral">{detail.status}</Badge>
                        <RiskIndicator tier={detail.priority} compact />
                      </div>
                      <h2 className="mt-1 text-[18px] font-semibold text-[var(--text-primary)]">{detail.title}</h2>
                      {detail.objective && (
                        <p className="mt-0.5 text-[14px] text-[var(--text-secondary)]">Objective: {detail.objective}</p>
                      )}
                    </div>

                    {detail.primary_account_id && (
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/graph?seed=${encodeURIComponent(detail.primary_account_id)}&case=${encodeURIComponent(detail.id)}`}
                          className={buttonVariants({ variant: "outline", size: "sm" })}
                        >
                          <Network className="h-3.5 w-3.5" /> Investigate Network (2D/3D)
                        </Link>
                      </div>
                    )}
                  </div>

                  {/* Validated Status Transitions Bar */}
                  <div className="flex flex-wrap items-center gap-2.5 pt-2.5 border-t border-[var(--border-subtle)] text-xs">
                    <span className="text-[var(--text-muted)] shrink-0">Lifecycle:</span>
                    <select
                      aria-label="Transition case status"
                      value={detail.status}
                      disabled={transitionMutation.isPending}
                      onChange={(e) => transitionMutation.mutate(e.target.value)}
                      className="h-10 w-44 shrink-0 rounded-[8px] border border-[var(--border-interactive)] bg-[var(--bg-secondary)] px-3 text-sm text-[var(--text-primary)]"
                    >
                      {CASE_STATUSES.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                    <div className="flex-1 min-w-[180px]">
                      <Input
                        value={statusReason}
                        onChange={(e) => setStatusReason(e.target.value)}
                        placeholder="Optional transition rationale..."
                      />
                    </div>
                  </div>

                  {/* Workspace Sub-Navigation Tabs: single clean scrollable horizontal tab strip */}
                  <div className="flex items-center gap-1 overflow-x-auto pt-2 border-t border-[var(--border-subtle)] pb-1">
                    {[
                      { id: "overview", label: `Overview & XAI (${detail.linked_transactions.length})`, icon: ShieldAlert },
                      { id: "evidence", label: `Evidence Locker (${detail.evidence.length})`, icon: Paperclip },
                      { id: "notes", label: `Notes (${detail.notes.length})`, icon: FileText },
                      { id: "timeline", label: `Audit Timeline (${detail.timeline.length})`, icon: Clock },
                      { id: "reports", label: `Reports (${detail.reports.length})`, icon: FileCheck2 },
                    ].map((t) => {
                      const Icon = t.icon;
                      const isActive = activeTab === t.id;
                      return (
                        <Button
                          key={t.id}
                          size="sm"
                          variant={isActive ? "primary" : "ghost"}
                          className="shrink-0 whitespace-nowrap"
                          onClick={() => setActiveTab(t.id as typeof activeTab)}
                        >
                          <Icon className="h-3.5 w-3.5" /> {t.label}
                        </Button>
                      );
                    })}
                  </div>
                </PanelBody>
              </SurfacePanel>

              {/* TAB 1: OVERVIEW & XAI */}
              {activeTab === "overview" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <SurfacePanel>
                      <PanelHeader><PanelTitle>Linked Alerts ({detail.linked_alerts.length})</PanelTitle></PanelHeader>
                      <PanelBody className="space-y-2 text-xs">
                        {detail.linked_alerts.length === 0 ? (
                          <p className="text-[var(--text-muted)]">No alerts linked yet.</p>
                        ) : (
                          detail.linked_alerts.map((al) => (
                            <div key={al.id} className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 space-y-1">
                              <div className="flex items-center justify-between">
                                <RiskIndicator tier={al.severity} score={al.composite_risk_score} compact />
                                <Badge tone="neutral">{al.status}</Badge>
                              </div>
                              <p className="text-[var(--text-secondary)]">{al.trigger_reason}</p>
                            </div>
                          ))
                        )}
                      </PanelBody>
                    </SurfacePanel>

                    <SurfacePanel>
                      <PanelHeader><PanelTitle>Linked Accounts ({detail.linked_accounts.length})</PanelTitle></PanelHeader>
                      <PanelBody className="space-y-2 text-[14px]">
                        {detail.linked_accounts.length === 0 ? (
                          <p className="text-[var(--text-muted)]">No accounts linked yet.</p>
                        ) : (
                          detail.linked_accounts.map((a) => (
                            <div key={a.id} className="flex items-center justify-between rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 font-mono text-[13px]">
                              <Link href={`/accounts?id=${a.id}`} className="text-[var(--accent-primary-text)] hover:underline">
                                {a.canonical_account_id}
                              </Link>
                              <RiskIndicator tier={a.risk_tier} score={a.account_risk_score} compact />
                            </div>
                          ))
                        )}
                      </PanelBody>
                    </SurfacePanel>
                  </div>

                  <SurfacePanel>
                    <PanelHeader>
                      <PanelTitle>Linked Transactions &amp; Explainable AI Inspection</PanelTitle>
                    </PanelHeader>
                    <PanelBody className="space-y-3">
                      {detail.linked_transactions.length === 0 ? (
                        <p className="text-[14px] text-[var(--text-muted)]">No transactions linked to this dossier yet.</p>
                      ) : (
                        <div className="overflow-x-auto rounded-[8px] border border-[var(--border-primary)]">
                          <table className="w-full text-left text-[14px]">
                            <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-primary)] text-[12px] uppercase text-[var(--text-secondary)]">
                              <tr>
                                <th className="px-3 py-2.5">From → To</th>
                                <th className="px-3 py-2.5 text-right">Amount</th>
                                <th className="px-3 py-2.5">Format</th>
                                <th className="px-3 py-2.5">Risk Index</th>
                                <th className="px-3 py-2.5 text-right">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--border-subtle)] font-mono text-[13px]">
                              {detail.linked_transactions.map((tx) => (
                                <tr key={tx.id}>
                                  <td className="px-3 py-2.5">{tx.canonical_from} → {tx.canonical_to}</td>
                                  <td className="px-3 py-2.5 text-right">{tx.amount_paid.toLocaleString()} {tx.payment_currency}</td>
                                  <td className="px-3 py-2.5 font-sans">{tx.payment_format}</td>
                                  <td className="px-3 py-2.5">{tx.composite_risk_score ?? "—"}/100</td>
                                  <td className="px-3 py-2.5 text-right font-sans">
                                    <Button size="sm" variant="outline" onClick={() => setSelectedTxForXai(tx.id)}>
                                      Inspect XAI
                                    </Button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {selectedTxForXai && (
                        <div className="pt-2 border-t border-[var(--border-subtle)]">
                          <ExplainabilityWorkbench
                            transactionId={selectedTxForXai}
                            onAttachExplanationEvidence={(expl) =>
                              attachXaiMutation.mutate({
                                refId: expl.explanation_id,
                                modelVersion: expl.prediction_snapshot.model_version,
                                caption: `3-Layer XAI Evidence (${expl.methodology}) for tx ${expl.transaction_id.slice(0, 8)}`,
                                snapshot: {
                                  prediction_snapshot: expl.prediction_snapshot,
                                  top_deviations: expl.statistical_evidence.top_deviations.slice(0, 5),
                                  top_sensitivities: expl.model_sensitivity_evidence.top_contributions.slice(0, 5),
                                },
                              })
                            }
                          />
                        </div>
                      )}
                    </PanelBody>
                  </SurfacePanel>
                </div>
              )}

              {/* TAB 2: EVIDENCE LOCKER */}
              {activeTab === "evidence" && (
                <SurfacePanel>
                  <PanelHeader><PanelTitle>Immutable Evidence Locker</PanelTitle></PanelHeader>
                  <PanelBody className="space-y-4 text-[14px]">
                    <div className="rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-elevated)] p-3.5 space-y-2">
                      <p className="font-semibold text-[var(--text-primary)]">Upload Private Supporting Document (Max 10 MB)</p>
                      <div className="flex flex-wrap items-center gap-2">
                        <Input
                          value={uploadCaption}
                          onChange={(e) => setUploadCaption(e.target.value)}
                          placeholder="Evidence description / caption..."
                          className="w-60"
                        />
                        <input
                          type="file"
                          accept=".png,.jpg,.jpeg,.pdf,.json,.txt,.csv"
                          onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                          className="text-[13px]"
                        />
                        <Button
                          size="sm"
                          variant="primary"
                          loading={uploadEvidenceMutation.isPending}
                          disabled={!uploadFile}
                          onClick={() => uploadEvidenceMutation.mutate()}
                        >
                          {uploadEvidenceMutation.isPending ? "Uploading..." : "Attach File"}
                        </Button>
                      </div>
                    </div>

                    {detail.evidence.length === 0 ? (
                      <EmptyState
                        icon={Paperclip}
                        title="No evidence items attached"
                        description="Attach XAI snapshots, graph snapshots from /graph, or private supporting files above."
                      />
                    ) : (
                      <div className="space-y-2.5">
                        {detail.evidence.map((ev) => (
                          <div
                            key={ev.id}
                            className="flex items-start justify-between gap-3 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5"
                          >
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <Badge tone="accent" showIcon={false}>{ev.evidence_type}</Badge>
                                {ev.model_version && <Badge tone="neutral" showIcon={false} className="font-mono">{ev.model_version}</Badge>}
                                <span className="font-mono text-[12px] text-[var(--text-muted)]">
                                  {ev.created_at.slice(0, 19)}Z
                                </span>
                              </div>
                              <p className="font-medium text-[var(--text-primary)]">{ev.caption}</p>
                              {ev.integrity_sha256 && (
                                <p className="font-mono text-[12px] text-[var(--text-muted)]">
                                  SHA-256: {ev.integrity_sha256}
                                </p>
                              )}
                            </div>
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label="Remove evidence"
                              onClick={() => removeEvidenceMutation.mutate(ev.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-[var(--status-danger)]" />
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </PanelBody>
                </SurfacePanel>
              )}

              {/* TAB 3: NOTES & REVISIONS */}
              {activeTab === "notes" && (
                <SurfacePanel>
                  <PanelHeader><PanelTitle>Investigator Notes &amp; Revision History</PanelTitle></PanelHeader>
                  <PanelBody className="space-y-4 text-xs">
                    <div className="space-y-2">
                      <textarea
                        rows={3}
                        value={noteInput}
                        onChange={(e) => setNoteInput(e.target.value)}
                        placeholder="Record analytical observation, counterparty pattern summary, or escalation justification..."
                        className="w-full rounded-[6px] border border-[var(--border-primary)] bg-[var(--bg-elevated)] p-2.5 text-xs text-[var(--text-primary)]"
                      />
                      <div className="flex justify-end">
                        <Button
                          size="sm"
                          variant="primary"
                          loading={createNoteMutation.isPending}
                          disabled={!noteInput.trim()}
                          onClick={() => createNoteMutation.mutate()}
                        >
                          {createNoteMutation.isPending ? "Saving note..." : "Add Investigator Note"}
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-2.5 text-[14px]">
                      {detail.notes.map((n) => (
                        <div key={n.id} className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 space-y-2">
                          <div className="flex items-center justify-between text-[13px] text-[var(--text-muted)] font-mono">
                            <span>{n.author_email ?? "Investigator"} | {n.created_at.slice(0, 19)}Z</span>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setEditingNoteId(n.id);
                                setEditingNoteText(n.content_markdown);
                              }}
                            >
                              <Edit3 className="h-3.5 w-3.5" /> Edit
                            </Button>
                          </div>
                          {editingNoteId === n.id ? (
                            <div className="space-y-2">
                              <textarea
                                rows={3}
                                value={editingNoteText}
                                onChange={(e) => setEditingNoteText(e.target.value)}
                                className="w-full rounded-[8px] border border-[var(--border-interactive)] bg-[var(--bg-surface)] p-2.5 text-[14px]"
                              />
                              <div className="flex gap-2 justify-end">
                                <Button size="sm" variant="outline" onClick={() => setEditingNoteId(null)}>Cancel</Button>
                                <Button
                                  size="sm"
                                  variant="primary"
                                  loading={updateNoteMutation.isPending}
                                  onClick={() => updateNoteMutation.mutate()}
                                >
                                  {updateNoteMutation.isPending ? "Saving..." : "Save Revision"}
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <p className="text-[var(--text-primary)] whitespace-pre-wrap">{n.content_markdown}</p>
                          )}
                          {n.revisions && n.revisions.length > 0 && (
                            <details className="text-[13px] text-[var(--text-secondary)]">
                              <summary className="cursor-pointer inline-flex items-center gap-1 hover:text-[var(--text-primary)]">
                                <History className="h-3.5 w-3.5" /> {n.revisions.length} preserved prior revision(s)
                              </summary>
                              <div className="mt-1.5 space-y-1 pl-3 border-l border-[var(--border-primary)]">
                                {n.revisions.map((r) => (
                                  <div key={r.id}>
                                    <span className="font-mono text-[12px] text-[var(--text-muted)]">
                                      Rev #{r.revision_number} ({r.edited_at.slice(0, 19)}):
                                    </span>{" "}
                                    {r.previous_content}
                                  </div>
                                ))}
                              </div>
                            </details>
                          )}
                        </div>
                      ))}
                    </div>
                  </PanelBody>
                </SurfacePanel>
              )}

              {/* TAB 4: CHRONOLOGICAL TIMELINE */}
              {activeTab === "timeline" && (
                <SurfacePanel>
                  <PanelHeader><PanelTitle>Server-Generated Investigation Audit Timeline</PanelTitle></PanelHeader>
                  <PanelBody className="space-y-2.5 text-[14px]">
                    {detail.timeline.map((ev) => (
                      <div key={ev.id} className="flex items-start justify-between gap-3 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
                        <div className="space-y-1">
                          <Badge tone="neutral" showIcon={false} className="font-mono">{ev.event_type}</Badge>
                          <p className="text-[var(--text-primary)]">{ev.summary}</p>
                        </div>
                        <div className="text-right font-mono text-[12px] text-[var(--text-muted)] shrink-0">
                          <div>{ev.created_at.slice(0, 19)}Z</div>
                          <div>{ev.actor_email ?? "system"}</div>
                        </div>
                      </div>
                    ))}
                  </PanelBody>
                </SurfacePanel>
              )}

              {/* TAB 5: PDF & VERSIONED REPORTS */}
              {activeTab === "reports" && (
                <SurfacePanel>
                  <PanelHeader>
                    <PanelTitle>Generated Investigation Reports</PanelTitle>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <RefreshIndicator active={detailQuery.isFetching && !detailQuery.isLoading} label="Updating..." />
                      <Button size="sm" variant="primary" loading={generateReportMutation.isPending} onClick={() => generateReportMutation.mutate("pdf")}>
                        {generateReportMutation.isPending ? "Generating..." : "Generate PDF"}
                      </Button>
                      <Button size="sm" variant="outline" disabled={generateReportMutation.isPending} onClick={() => generateReportMutation.mutate("markdown")}>
                        Markdown
                      </Button>
                      <Button size="sm" variant="outline" disabled={generateReportMutation.isPending} onClick={() => generateReportMutation.mutate("json")}>
                        JSON
                      </Button>
                    </div>
                  </PanelHeader>
                  <PanelBody className="space-y-2.5 text-[14px]">
                    {detail.reports.length === 0 ? (
                      <EmptyState
                        icon={FileCheck2}
                        title="No reports exported yet"
                        description="Generate a verified PDF report containing case metadata, linked transactions, XAI charts, notes, and audit timeline."
                      />
                    ) : (
                      detail.reports.map((rep) => (
                        <div key={rep.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 font-mono">
                              <Badge tone="positive" showIcon={false}>
                                {rep.format.toUpperCase()} v{rep.report_version}
                              </Badge>
                              <span className="text-[13px] text-[var(--text-muted)]">
                                {rep.file_size_bytes ? `${rep.file_size_bytes.toLocaleString()} bytes` : ""} | {rep.created_at.slice(0, 19)}Z
                              </span>
                            </div>
                            {rep.file_sha256 && (
                              <div className="font-mono text-[12px] text-[var(--text-muted)]">
                                SHA-256: {rep.file_sha256}
                              </div>
                            )}
                          </div>
                          <Button size="sm" variant="outline" onClick={() => void downloadReport(rep.id)}>
                            <Download className="h-3.5 w-3.5" /> Signed Download
                          </Button>
                        </div>
                      ))
                    )}
                  </PanelBody>
                </SurfacePanel>
              )}
            </>
          )}
        </div>
      </div>

      {/* Create New Case Modal */}
      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent
          title="Open New Investigation Case"
          description="Persists an owner-isolated financial investigation record in Supabase PostgreSQL."
        >
          <div className="space-y-3.5 text-[14px]">
            <label htmlFor="case-new-title" className="block space-y-1.5">
              <span className="text-[13px] font-medium text-[var(--text-secondary)]">Case Title</span>
              <Input id="case-new-title" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="e.g. Cross-Bank Fan-Out Cluster Review" />
            </label>
            <label htmlFor="case-new-priority" className="block space-y-1.5">
              <span className="text-[13px] font-medium text-[var(--text-secondary)]">Priority</span>
              <select
                id="case-new-priority"
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as "Low" | "Medium" | "High" | "Critical")}
                className="h-11 w-full rounded-[8px] border border-[var(--border-interactive)] bg-[var(--bg-elevated)] px-3 text-[15px] text-[var(--text-primary)]"
              >
                {["Low", "Medium", "High", "Critical"].map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </label>
            <label htmlFor="case-new-objective" className="block space-y-1.5">
              <span className="text-[13px] font-medium text-[var(--text-secondary)]">Investigation Objective</span>
              <Input id="case-new-objective" value={newObjective} onChange={(e) => setNewObjective(e.target.value)} placeholder="Verify anomaly evidence & counterparty flow..." />
            </label>
            <label htmlFor="case-new-desc" className="block space-y-1.5">
              <span className="text-[13px] font-medium text-[var(--text-secondary)]">Initial Description</span>
              <textarea
                id="case-new-desc"
                rows={3}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                className="w-full rounded-[8px] border border-[var(--border-interactive)] bg-[var(--bg-elevated)] p-2.5 text-[14px] text-[var(--text-primary)]"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setNewOpen(false)}>Cancel</Button>
              <Button
                variant="primary"
                size="sm"
                loading={createCaseMutation.isPending}
                disabled={newTitle.trim().length < 3}
                onClick={() => createCaseMutation.mutate()}
              >
                {createCaseMutation.isPending ? "Creating Case..." : "Create Case"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </CommandCenterShell>
  );
}

export default function InvestigationWorkspacePage() {
  return (
    <Suspense fallback={<PageLoader message="Loading Investigation Cases..." />}>
      <InvestigationWorkspaceContent />
    </Suspense>
  );
}
