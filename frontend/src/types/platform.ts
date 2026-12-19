/** Typed API contracts shared across Phase 6/7 frontend pages and components. */

export type RiskTier = "Low" | "Medium" | "High" | "Critical";

export interface DashboardDatasetInfo {
  id: string;
  name: string;
  source_type: string;
  total_rows: number;
  operational_rows: number;
  illicit_count: number;
  min_timestamp: string | null;
  max_timestamp: string | null;
}

export interface ActiveModelSummary {
  id: string;
  version_tag: string;
  decision_threshold: number;
  boundary_epsilon: number;
  algorithm: string;
  feature_tier: string;
  normal_sample_limit: number;
}

export interface ReplaySummary {
  id: string;
  status: string;
  speed_multiplier: number;
  processed_count: number;
  alerts_generated: number;
  updated_at: string;
}

export interface AnalyticsSummaryDTO {
  dataset: DashboardDatasetInfo | null;
  total_source_transactions: number;
  monitored_transactions: number;
  scored_transactions: number;
  suspicious_transactions: number;
  uncertain_boundary_transactions: number;
  suspicious_rate_pct: number;
  total_accounts: number;
  high_risk_accounts: number;
  open_alerts: number;
  critical_alerts: number;
  mean_risk_score: number;
  p95_risk_score: number;
  active_model: ActiveModelSummary | null;
  latest_replay: ReplaySummary | null;
}

export interface RiskTrendPoint {
  bucket_start: string;
  tx_count: number;
  volume_usd: number;
  flagged_count: number;
  avg_risk_score: number;
}

export interface RiskDistributionDTO {
  transaction_bins: Array<{ band: string; count: number }>;
  account_tiers: Array<{ risk_tier: string; count: number }>;
}

export interface ClusterSummaryItem {
  cluster_id: string;
  node_count: number;
  edge_count: number;
  flagged_edge_count: number;
  mean_risk_score: number;
  max_risk_score: number;
  internal_volume_usd: number;
  classification_note: string;
  top_accounts: string[];
}

export interface AnalyticsClustersDTO {
  dataset_id: string | null;
  node_count?: number;
  edge_count?: number;
  community_count?: number;
  live_clusters: ClusterSummaryItem[];
}

export interface TransactionRowDTO {
  id: string;
  dataset_id: string;
  tx_external_id: string;
  source_row_index: number;
  tx_timestamp: string;
  from_account_id: string;
  to_account_id: string;
  canonical_from: string;
  canonical_to: string;
  from_bank_code: string;
  to_bank_code: string;
  amount_paid: number;
  payment_currency: string;
  amount_received: number;
  receiving_currency: string;
  amount_paid_usd: number;
  payment_format: string;
  is_self_loop: boolean;
  is_cross_bank: boolean;
  is_cross_currency: boolean;
  ingestion_source: string;
  raw_anomaly_score: number | null;
  composite_risk_score: number | null;
  is_flagged: boolean | null;
  is_uncertain_boundary: boolean | null;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  has_next: boolean;
}

export interface ReplaySessionDTO {
  id: string;
  dataset_id: string;
  model_id: string | null;
  initiated_by: string;
  status: "idle" | "running" | "paused" | "stopped" | "completed" | "failed";
  speed_multiplier: number;
  start_row_index: number;
  current_row_index: number;
  end_row_index: number;
  processed_count: number;
  alerts_generated: number;
  failure_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface AccountRowDTO {
  id: string;
  dataset_id: string;
  canonical_account_id: string;
  bank_code: string;
  account_raw: string;
  entity_name: string | null;
  total_in_tx: number;
  total_out_tx: number;
  total_in_usd: number;
  total_out_usd: number;
  self_loop_count: number;
  unique_counterparties: number;
  cluster_id: string | null;
  account_risk_score: number;
  risk_tier: RiskTier;
  ato_shift_score: number;
  last_tx_at: string | null;
}

export interface AlertRowDTO {
  id: string;
  dataset_id: string;
  transaction_id: string | null;
  account_id: string;
  prediction_id: string | null;
  severity: RiskTier;
  status: string;
  trigger_reason: string;
  raw_anomaly_score: number;
  composite_risk_score: number;
  is_uncertain_boundary: boolean;
  created_at: string;
  updated_at: string;
  canonical_account_id: string;
  entity_name: string | null;
  tx_timestamp: string | null;
  amount_paid_usd: number | null;
  payment_format: string | null;
}

export interface CanonicalGraphNode {
  id: string;
  db_id?: string;
  bank_code: string;
  account_label: string;
  risk_score: number;
  risk_tier: RiskTier;
  cluster_id: string | null;
  in_degree: number;
  out_degree: number;
  total_volume_usd: number;
  self_loop_count: number;
  pagerank: number;
  alert_count: number;
  is_seed: boolean;
}

export interface CanonicalGraphEdge {
  id: string;
  source: string;
  target: string;
  tx_count: number;
  total_amount_usd: number;
  max_amount_usd: number;
  risk_score: number;
  risk_tier: RiskTier;
  flagged_tx_count: number;
  primary_format: string;
  first_tx_ts: string;
  last_tx_ts: string;
  sample_tx_ids: string[];
  cluster_bridge: boolean;
}

export interface CanonicalGraphDTO {
  meta: {
    dataset_id: string;
    seed_account_id: string | null;
    node_count: number;
    edge_count: number;
    truncated_by_budget: boolean;
    max_nodes_budget: number;
    max_edges_budget: number;
  };
  nodes: CanonicalGraphNode[];
  edges: CanonicalGraphEdge[];
  clusters: Array<{
    cluster_id: string;
    node_count: number;
    edge_count: number;
    mean_risk_score: number;
    total_volume_usd: number;
  }>;
}

export interface InvestigationCaseDTO {
  id: string;
  case_number: string;
  title: string;
  description: string | null;
  priority: RiskTier;
  status: string;
  primary_account_id: string | null;
  primary_account_canonical: string | null;
  source_alert_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface EvaluationSplitDTO {
  precision_score: number;
  recall_score: number;
  f1_score: number;
  average_precision: number;
  fpr: number;
  supplementary_roc_auc?: number | null;
  precision_at_k: Record<string, number>;
  confusion_matrix: { tn: number; fp: number; fn: number; tp: number; total: number; positive_count: number };
  pr_curve_points?: { precision: number[]; recall: number[] };
  fp_slice_analysis?: Record<string, unknown>;
  inference_p50_ms: number;
  inference_p95_ms: number;
  typology_breakdown?: Record<string, { count: number; detected: number; recall: number }>;
  shap_benchmark?: Record<string, unknown> | null;
}

export interface ComparedModelDTO {
  experiment_id: string;
  model_id: string;
  name: string;
  version_tag: string;
  algorithm: string;
  feature_tier: string;
  normal_sample_limit: number;
  hyperparameters: Record<string, unknown>;
  train_runtime_sec: number;
  decision_threshold: number;
  is_active: boolean;
  artifact_bytes: number | null;
  evaluations: Record<string, EvaluationSplitDTO>;
}

export interface StatDeviationItemDTO {
  feature: string;
  group?: string;
  unit?: string;
  observed: number;
  normal_mean: number;
  normal_median?: number;
  normal_p95: number;
  iqr?: number;
  z_score: number;
  robust_z?: number;
  abs_z: number;
  direction: "above_normal" | "below_normal";
  reference_window?: string;
  reference_sample_size?: number;
  data_availability?: string;
}

export interface SensitivityItemDTO {
  feature: string;
  perturbation_kind?: string;
  observed_value?: string | number;
  reference_value?: string | number;
  unit?: string;
  anomaly_delta_vs_median: number;
  abs_delta: number;
  effect: "increases_anomaly" | "reduces_anomaly" | "neutral";
}

export interface ShapAttributionItemDTO {
  feature: string;
  shap_value: number;
  abs_shap: number;
  effect: "increases_anomaly" | "reduces_anomaly";
}

export interface ExplanationDossierDTO {
  explanation_id: string;
  prediction_id: string;
  transaction_id: string;
  model_id: string;
  dataset_id: string;
  explanation_version: string;
  methodology: string;
  status: string;
  cached: boolean;
  historical_reference_ts: string | null;
  computation_runtime_ms: number;
  created_at: string;
  prediction_snapshot: {
    tx_external_id?: string;
    tx_timestamp?: string;
    amount_paid?: number;
    payment_currency?: string;
    amount_paid_usd?: number;
    payment_format?: string;
    canonical_from?: string;
    canonical_to?: string;
    model_version?: string;
    algorithm?: string;
    feature_tier?: string;
    raw_anomaly_score: number;
    composite_risk_score: number;
    calibrated_probability: number | null;
    applied_threshold_anomaly: number;
    val_p50_anomaly?: number;
    val_p99_anomaly?: number;
    is_flagged: boolean;
    is_uncertain_boundary: boolean;
    prediction_timestamp: string;
    alert_id?: string | null;
    alert_status?: string | null;
    alert_severity?: string | null;
  };
  statistical_evidence: {
    method: string;
    reference_window?: string;
    reference_sample_size?: number;
    cold_start_account?: boolean;
    disclaimer: string;
    caveats?: string[];
    top_deviations: StatDeviationItemDTO[];
  };
  model_sensitivity_evidence: {
    method: string;
    computation_ms?: number;
    baseline_anomaly_score?: number;
    disclaimer: string;
    top_contributions: SensitivityItemDTO[];
    grouped_sensitivities?: SensitivityItemDTO[];
  };
  shap_evidence: {
    available: boolean;
    method?: string;
    background_samples?: number;
    background_source?: string;
    nsamples?: number;
    latency_ms?: number;
    expected_baseline_score?: number;
    predicted_anomaly_score?: number;
    top_attributions?: ShapAttributionItemDTO[];
    limitations?: string;
    error?: string;
  } | null;
  behavioural_summary: {
    methodology: string;
    account_takeover_limitation: string;
    findings: Array<{
      category: string;
      title: string;
      evidence: string;
      supporting_features: Record<string, unknown>;
    }>;
  };
  graph_evidence: {
    graph_scope: string;
    historical_snapshot_timestamp: string;
    model_version: string;
    truncated: boolean;
    visible_nodes: number;
    visible_edges: number;
    sender_summary?: {
      account_key: string;
      db_id: string;
      risk_score: number;
      pagerank_score: number;
      community_id: string | null;
      in_degree_window: number;
      out_degree_window: number;
    };
    receiver_summary?: {
      account_key: string;
      db_id: string;
      risk_score: number;
      pagerank_score: number;
      community_id: string | null;
      in_degree_window: number;
      out_degree_window: number;
    };
    connected_accounts_sample?: CanonicalGraphNode[];
    connected_edges_sample?: CanonicalGraphEdge[];
    associated_flagged_transactions?: Array<Record<string, unknown>>;
    limitations: string;
  };
  limitations: string[];
}

export interface CaseEvidenceDTO {
  id: string;
  case_id: string;
  evidence_type: string;
  reference_id: string | null;
  caption: string | null;
  dataset_version?: string | null;
  model_version?: string | null;
  historical_context?: Record<string, unknown>;
  snapshot_payload?: Record<string, unknown> | null;
  storage_path?: string | null;
  integrity_sha256?: string | null;
  created_at: string;
}

export interface CaseNoteDTO {
  id: string;
  case_id: string;
  content_markdown: string;
  author_email?: string | null;
  created_at: string;
  updated_at: string;
  revisions?: Array<{
    id: string;
    previous_content: string;
    revision_number: number;
    edited_at: string;
  }>;
}

export interface InvestigationReportDTO {
  id: string;
  case_id: string;
  format: string;
  report_version: number;
  status: string;
  storage_path: string;
  file_sha256?: string | null;
  file_size_bytes?: number | null;
  generated_by_email?: string | null;
  summary_metrics?: Record<string, unknown>;
  created_at: string;
}

export interface CaseHistoryEventDTO {
  id: number;
  case_id: string;
  actor_id: string | null;
  actor_email?: string | null;
  event_type: string;
  summary: string;
  details: Record<string, unknown>;
  created_at: string;
}

export interface InvestigationCaseDetailDTO extends InvestigationCaseDTO {
  objective?: string | null;
  closed_at?: string | null;
  closure_reason?: string | null;
  archived_at?: string | null;
  evidence_count?: number;
  linked_alert_count?: number;
  notes_count?: number;
  evidence: CaseEvidenceDTO[];
  notes: CaseNoteDTO[];
  linked_alerts: Array<{
    id: string;
    severity: string;
    status: string;
    composite_risk_score: number;
    raw_anomaly_score: number;
    trigger_reason: string;
    transaction_id: string | null;
    account_id: string;
    canonical_account_id: string;
  }>;
  linked_accounts: Array<{
    id: string;
    canonical_account_id: string;
    bank_code: string;
    account_risk_score: number;
    risk_tier: string;
    flagged_tx_count: number;
    total_amount_usd: number;
    role: string;
  }>;
  linked_transactions: Array<{
    id: string;
    tx_external_id: string;
    tx_timestamp: string;
    amount_paid: number;
    payment_currency: string;
    amount_paid_usd: number;
    payment_format: string;
    canonical_from: string;
    canonical_to: string;
    raw_anomaly_score: number | null;
    composite_risk_score: number | null;
    model_version: string | null;
  }>;
  timeline: CaseHistoryEventDTO[];
  reports: InvestigationReportDTO[];
  reviews: Array<Record<string, unknown>>;
}
