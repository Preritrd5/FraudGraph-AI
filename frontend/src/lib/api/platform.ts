/** Typed FastAPI service client covering Phase 5-7 operational endpoints. */

import { apiFetch } from "@/lib/api/client";
import type {
  AccountRowDTO,
  AlertRowDTO,
  AnalyticsClustersDTO,
  AnalyticsSummaryDTO,
  CanonicalGraphDTO,
  CaseEvidenceDTO,
  CaseHistoryEventDTO,
  CaseNoteDTO,
  ComparedModelDTO,
  ExplanationDossierDTO,
  InvestigationCaseDTO,
  InvestigationCaseDetailDTO,
  InvestigationReportDTO,
  PaginatedResponse,
  ReplaySessionDTO,
  RiskDistributionDTO,
  RiskTrendPoint,
  TransactionRowDTO,
} from "@/types/platform";

function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") {
      sp.set(k, String(v));
    }
  }
  const str = sp.toString();
  return str ? `?${str}` : "";
}

export const platformApi = {
  // Analytics
  getAnalyticsSummary: (datasetId?: string) =>
    apiFetch<AnalyticsSummaryDTO>(`/api/v1/analytics/summary${qs({ dataset_id: datasetId })}`),
  getAnalyticsTrends: (bucketHours = 6, datasetId?: string) =>
    apiFetch<{ bucket_hours: number; items: RiskTrendPoint[] }>(
      `/api/v1/analytics/trends${qs({ bucket_hours: bucketHours, dataset_id: datasetId })}`
    ),
  getRiskDistribution: (datasetId?: string) =>
    apiFetch<RiskDistributionDTO>(`/api/v1/analytics/risk-distribution${qs({ dataset_id: datasetId })}`),
  getAnalyticsClusters: (limit = 12, datasetId?: string) =>
    apiFetch<AnalyticsClustersDTO>(`/api/v1/analytics/clusters${qs({ limit, dataset_id: datasetId })}`),

  // Datasets
  getDatasetQuality: (datasetId: string) =>
    apiFetch<Record<string, unknown>>(`/api/v1/datasets/${datasetId}/quality`),

  // Transactions & Inference
  listTransactions: (params: {
    page?: number;
    page_size?: number;
    flagged_only?: boolean;
    min_risk_score?: number;
    payment_format?: string;
    currency?: string;
    search?: string;
    dataset_id?: string;
  }) => apiFetch<PaginatedResponse<TransactionRowDTO>>(`/api/v1/transactions${qs(params)}`),

  getTransactionDetail: (txId: string) =>
    apiFetch<Record<string, unknown>>(`/api/v1/transactions/${txId}`),

  getPredictionExplain: (txId: string) =>
    apiFetch<Record<string, unknown>>(`/api/v1/predictions/${txId}/explain`),

  scoreLiveTransaction: (payload: {
    dataset_id?: string;
    from_bank_code: string;
    from_account_raw: string;
    to_bank_code: string;
    to_account_raw: string;
    amount_paid: number;
    payment_currency: string;
    amount_received: number;
    receiving_currency: string;
    payment_format: string;
    persist_simulated: boolean;
  }) =>
    apiFetch<Record<string, unknown>>("/api/v1/inference/transaction", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Replay
  listReplaySessions: () => apiFetch<ReplaySessionDTO[]>("/api/v1/replay/sessions?limit=15"),
  createReplaySession: (payload: {
    dataset_id: string;
    speed_multiplier: number;
    start_row_index: number;
    end_row_index: number;
  }) =>
    apiFetch<ReplaySessionDTO>("/api/v1/replay/sessions", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getReplaySession: (id: string) => apiFetch<ReplaySessionDTO>(`/api/v1/replay/sessions/${id}`),
  startReplay: (id: string) =>
    apiFetch<ReplaySessionDTO>(`/api/v1/replay/sessions/${id}/start`, { method: "POST" }),
  pauseReplay: (id: string) =>
    apiFetch<ReplaySessionDTO>(`/api/v1/replay/sessions/${id}/pause`, { method: "POST" }),
  resumeReplay: (id: string) =>
    apiFetch<ReplaySessionDTO>(`/api/v1/replay/sessions/${id}/resume`, { method: "POST" }),
  stopReplay: (id: string) =>
    apiFetch<ReplaySessionDTO>(`/api/v1/replay/sessions/${id}/stop`, { method: "POST" }),
  resetReplay: (id: string) =>
    apiFetch<ReplaySessionDTO>(`/api/v1/replay/sessions/${id}/reset`, { method: "POST" }),
  setReplaySpeed: (id: string, speed_multiplier: number) =>
    apiFetch<ReplaySessionDTO>(`/api/v1/replay/sessions/${id}/speed`, {
      method: "PATCH",
      body: JSON.stringify({ speed_multiplier }),
    }),

  // Accounts
  listAccounts: (params: {
    page?: number;
    page_size?: number;
    risk_tier?: string;
    search?: string;
    dataset_id?: string;
  }) => apiFetch<PaginatedResponse<AccountRowDTO>>(`/api/v1/accounts${qs(params)}`),
  getAccountProfile: (id: string) => apiFetch<Record<string, unknown>>(`/api/v1/accounts/${id}`),
  getAccountTransactions: (id: string, page = 1, page_size = 20) =>
    apiFetch<PaginatedResponse<TransactionRowDTO>>(
      `/api/v1/accounts/${id}/transactions${qs({ page, page_size })}`
    ),
  getAccountNeighbors: (id: string, hops = 1, max_nodes = 120) =>
    apiFetch<CanonicalGraphDTO>(`/api/v1/accounts/${id}/neighbors${qs({ hops, max_nodes })}`),

  // Graph
  exploreGraph: (params: {
    dataset_id?: string;
    seed_account_id?: string;
    hops?: number;
    max_nodes?: number;
    max_edges?: number;
    min_risk_score?: number;
    min_amount_usd?: number;
    start_ts?: string;
    end_ts?: string;
  }) => apiFetch<CanonicalGraphDTO>(`/api/v1/graph/explore${qs(params)}`),
  getGraphClusters: (datasetId?: string) =>
    apiFetch<{ dataset_id: string | null; clusters: unknown[]; total_communities: number }>(
      `/api/v1/graph/clusters${qs({ dataset_id: datasetId })}`
    ),
  traceGraphPaths: (sourceAccountId: string, maxDepth = 3) =>
    apiFetch<{ paths: Array<{ hop_count: number; accounts: string[]; edges: unknown[] }> }>(
      `/api/v1/graph/paths${qs({ source_account_id: sourceAccountId, max_depth: maxDepth })}`
    ),
  refreshGraphSnapshot: (datasetId?: string) =>
    apiFetch<{ job_id: string; status: string }>("/api/v1/graph/snapshots/refresh", {
      method: "POST",
      body: JSON.stringify({ dataset_id: datasetId ?? null }),
    }),

  // Alerts & Human Reviews
  listAlerts: (params: {
    page?: number;
    page_size?: number;
    severity?: string;
    status?: string;
    uncertain_only?: boolean;
    dataset_id?: string;
  }) => apiFetch<PaginatedResponse<AlertRowDTO>>(`/api/v1/alerts${qs(params)}`),
  getAlertDetail: (id: string) => apiFetch<Record<string, unknown>>(`/api/v1/alerts/${id}`),
  getAlertReviews: (id: string) =>
    apiFetch<{ alert_id: string; reviews: Array<Record<string, unknown>> }>(`/api/v1/alerts/${id}/reviews`),
  reviewAlert: (
    id: string,
    payload: {
      verdict: string;
      status_override?: string;
      rationale?: string;
      evidence_references?: string[];
      linked_case_id?: string | null;
    }
  ) =>
    apiFetch<{ review_id: string; alert_id: string; verdict: string; status: string }>(
      `/api/v1/alerts/${id}/review`,
      { method: "POST", body: JSON.stringify(payload) }
    ),

  // Explainable AI
  getPredictionExplanation: (txId: string, includeShap = false, force = false) =>
    apiFetch<ExplanationDossierDTO>(
      `/api/v1/predictions/${txId}/explain${qs({ include_shap: includeShap, force_regenerate: force })}`
    ),
  generatePredictionExplanation: (
    txId: string,
    payload: { include_shap?: boolean; async_job?: boolean; force_regenerate?: boolean }
  ) =>
    apiFetch<{ queued: boolean; job_id?: string; explanation?: ExplanationDossierDTO }>(
      `/api/v1/predictions/${txId}/explain`,
      { method: "POST", body: JSON.stringify(payload) }
    ),
  getExplanationVersions: (txId: string) =>
    apiFetch<{ transaction_id: string; versions: Array<Record<string, unknown>> }>(
      `/api/v1/predictions/${txId}/explanations`
    ),

  // Investigation Cases, Evidence, Notes, Timeline & PDF Reports
  listCases: (params: {
    page?: number;
    page_size?: number;
    status?: string;
    priority?: string;
    search?: string;
  }) =>
    apiFetch<
      PaginatedResponse<
        InvestigationCaseDTO & {
          evidence_count?: number;
          linked_alert_count?: number;
          notes_count?: number;
        }
      >
    >(`/api/v1/cases${qs(params)}`),
  createCase: (payload: {
    title: string;
    description?: string;
    objective?: string;
    priority?: "Low" | "Medium" | "High" | "Critical";
    primary_account_id?: string | null;
    source_alert_id?: string | null;
    linked_transaction_ids?: string[];
    linked_account_ids?: string[];
    linked_alert_ids?: string[];
  }) =>
    apiFetch<InvestigationCaseDetailDTO>("/api/v1/cases", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getCaseDetail: (caseId: string) =>
    apiFetch<InvestigationCaseDetailDTO>(`/api/v1/cases/${caseId}`),
  updateCase: (
    caseId: string,
    payload: { title?: string; description?: string; objective?: string; priority?: string }
  ) =>
    apiFetch<InvestigationCaseDetailDTO>(`/api/v1/cases/${caseId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  transitionCaseStatus: (caseId: string, nextStatus: string, reason?: string) =>
    apiFetch<{ case_id: string; status: string }>(`/api/v1/cases/${caseId}/status`, {
      method: "POST",
      body: JSON.stringify({ next_status: nextStatus, reason: reason || undefined }),
    }),
  linkCaseEntity: (
    caseId: string,
    payload: { entity_type: "alert" | "account" | "transaction"; entity_id: string; role?: string }
  ) =>
    apiFetch<{ linked: boolean }>(`/api/v1/cases/${caseId}/links`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  addCaseEvidence: (
    caseId: string,
    payload: {
      evidence_type: string;
      reference_id?: string;
      caption: string;
      dataset_version?: string;
      model_version?: string;
      historical_context?: Record<string, unknown>;
      snapshot_payload?: Record<string, unknown>;
    }
  ) =>
    apiFetch<CaseEvidenceDTO>(`/api/v1/cases/${caseId}/evidence`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  uploadCaseEvidenceFile: (caseId: string, caption: string, file: File) => {
    const fd = new FormData();
    fd.append("caption", caption);
    fd.append("file", file);
    return apiFetch<{ id: string; storage_path: string; integrity_sha256: string }>(
      `/api/v1/cases/${caseId}/evidence/upload`,
      { method: "POST", body: fd }
    );
  },
  removeCaseEvidence: (caseId: string, evidenceId: string) =>
    apiFetch<void>(`/api/v1/cases/${caseId}/evidence/${evidenceId}`, { method: "DELETE" }),
  createCaseNote: (caseId: string, contentMarkdown: string) =>
    apiFetch<CaseNoteDTO>(`/api/v1/cases/${caseId}/notes`, {
      method: "POST",
      body: JSON.stringify({ content_markdown: contentMarkdown }),
    }),
  updateCaseNote: (caseId: string, noteId: string, contentMarkdown: string) =>
    apiFetch<CaseNoteDTO>(`/api/v1/cases/${caseId}/notes/${noteId}`, {
      method: "PATCH",
      body: JSON.stringify({ content_markdown: contentMarkdown }),
    }),
  getCaseTimeline: (caseId: string) =>
    apiFetch<{ case_id: string; events: CaseHistoryEventDTO[] }>(`/api/v1/cases/${caseId}/timeline`),
  generateCaseReport: (caseId: string, format: "pdf" | "markdown" | "json" = "pdf") =>
    apiFetch<InvestigationReportDTO>(`/api/v1/cases/${caseId}/reports`, {
      method: "POST",
      body: JSON.stringify({ format, include_shap_summary: true }),
    }),
  listCaseReports: (caseId: string) =>
    apiFetch<{ case_id: string; reports: InvestigationReportDTO[] }>(`/api/v1/cases/${caseId}/reports`),
  getReportDownloadUrl: (caseId: string, reportId: string) =>
    apiFetch<{
      report_id: string;
      format: string;
      report_version: number;
      file_sha256: string;
      signed_url: string;
    }>(`/api/v1/cases/${caseId}/reports/${reportId}/download`),

  // ML Lab
  listExperiments: (page = 1, page_size = 20) =>
    apiFetch<PaginatedResponse<Record<string, unknown>>>(
      `/api/v1/ml/experiments${qs({ page, page_size })}`
    ),
  compareExperiments: (datasetId?: string) =>
    apiFetch<{ dataset_id: string | null; models: ComparedModelDTO[] }>(
      `/api/v1/ml/experiments/compare${qs({ dataset_id: datasetId })}`
    ),
  launchExperiment: (payload: {
    dataset_id?: string;
    name: string;
    algorithm: "one_class_svm" | "isolation_forest" | "lof";
    feature_tier: "tier1_tx" | "tier2_behaviour" | "tier3_graph";
    normal_sample_limit: number;
    random_seed: number;
    hyperparameters?: Record<string, unknown>;
    activate?: boolean;
  }) =>
    apiFetch<{ experiment_id: string; job_id: string; status: string }>("/api/v1/ml/experiments", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getModelEvaluations: (modelId: string) =>
    apiFetch<{ model: Record<string, unknown>; evaluations: Record<string, unknown> }>(
      `/api/v1/ml/models/${modelId}/evaluations`
    ),
  activateModel: (modelId: string) =>
    apiFetch<{ activated: boolean; model_id: string; version_tag: string }>(
      `/api/v1/ml/models/${modelId}/activate`,
      { method: "POST" }
    ),
};
