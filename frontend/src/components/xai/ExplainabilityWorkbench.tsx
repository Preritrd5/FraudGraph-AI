"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  Cpu,
  ExternalLink,
  GitFork,
  Layers,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { useTheme } from "@/components/providers/AppProviders";
import { PlotlyChart } from "@/components/charts/PlotlyChart";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { RiskIndicator } from "@/components/ui/RiskIndicator";
import { ErrorState, useToast } from "@/components/ui/FeedbackStates";
import { RefreshIndicator, Skeleton, SkeletonCard, SkeletonChart } from "@/components/shared/loading";
import { platformApi } from "@/lib/api/platform";
import { getChartPalette } from "@/lib/theme/palette";
import type { ExplanationDossierDTO } from "@/types/platform";

export function ExplainabilityWorkbench({
  transactionId,
  compact = false,
  onAttachExplanationEvidence,
}: {
  transactionId: string;
  compact?: boolean;
  onAttachExplanationEvidence?: (expl: ExplanationDossierDTO) => void;
}) {
  const { theme } = useTheme();
  const cp = getChartPalette(theme);
  const { pushToast } = useToast();
  const queryClient = useQueryClient();
  const [activeLayer, setActiveLayer] = useState<"statistical" | "sensitivity" | "graph">("statistical");

  const explainQuery = useQuery({
    queryKey: ["explanation", transactionId],
    queryFn: () => platformApi.getPredictionExplanation(transactionId, false, false),
    enabled: Boolean(transactionId),
  });

  const shapMutation = useMutation({
    mutationFn: (opts: { asyncJob: boolean }) =>
      platformApi.generatePredictionExplanation(transactionId, {
        include_shap: true,
        async_job: opts.asyncJob,
        force_regenerate: true,
      }),
    onSuccess: (res) => {
      if (res.queued) {
        pushToast({
          title: "KernelSHAP job queued",
          description: `Background job ${res.job_id?.slice(0, 8)} computing conditional KernelSHAP cleanly.`,
          tone: "info",
        });
      } else {
        void queryClient.invalidateQueries({ queryKey: ["explanation", transactionId] });
        pushToast({
          title: "KernelSHAP computed",
          description: `Latency: ${res.explanation?.shap_evidence?.latency_ms ?? 0} ms persisted to Supabase.`,
          tone: "positive",
        });
      }
    },
    onError: (err) =>
      pushToast({
        title: "Explanation generation failed",
        description: err instanceof Error ? err.message : "Error",
        tone: "danger",
      }),
  });

  if (explainQuery.isLoading) {
    return (
      <div className="space-y-4">
        <SkeletonCard lines={2} showAction />
        <SkeletonChart variant="bar" height={240} />
        <div className="space-y-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
    );
  }

  if (explainQuery.isError || !explainQuery.data) {
    return (
      <ErrorState
        title="Unable to load Explainable AI dossier"
        message={explainQuery.error instanceof Error ? explainQuery.error.message : "Explanation error"}
        onRetry={() => void explainQuery.refetch()}
      />
    );
  }

  const expl = explainQuery.data;
  const snap = expl.prediction_snapshot;
  const statDevs = expl.statistical_evidence?.top_deviations ?? [];
  const sensTop = expl.model_sensitivity_evidence?.top_contributions ?? [];
  const groupedSens = expl.model_sensitivity_evidence?.grouped_sensitivities ?? [];
  const shapTop = expl.shap_evidence?.top_attributions ?? [];
  const graphEv = expl.graph_evidence;

  const statColors = statDevs.map((d) =>
    d.z_score >= 0 ? cp.warningAmber : cp.primaryAccent
  );
  const sensColors = sensTop.map((s) =>
    s.anomaly_delta_vs_median >= 0 ? cp.highOrange : cp.secondaryAccent
  );
  const shapColors = shapTop.map((s) =>
    s.shap_value >= 0 ? cp.criticalRed : cp.positiveGreen
  );

  return (
    <div className="space-y-4 text-xs">
      {/* Header Prediction Boundary Summary */}
      <div className="rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-elevated)] p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <RiskIndicator
              tier={snap.alert_severity ?? (snap.composite_risk_score >= 85 ? "Critical" : snap.composite_risk_score >= 70 ? "High" : snap.composite_risk_score >= 40 ? "Medium" : "Low")}
              score={snap.composite_risk_score}
            />
            <Badge tone="neutral" showIcon={false} className="font-mono">
              {snap.model_version ?? expl.model_id.slice(0, 8)}
            </Badge>
            <Badge tone="accent" showIcon={false} className="font-mono">
              {expl.explanation_version} | {expl.cached ? "Cached" : "Fresh"} ({expl.computation_runtime_ms}ms)
            </Badge>
            <Badge tone="warning" showIcon={false}>
              Not a Calibrated Fraud Probability
            </Badge>
          </div>
          {onAttachExplanationEvidence && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onAttachExplanationEvidence(expl)}
            >
              Attach XAI to Case
            </Button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono text-[13px]">
          <div className="rounded-[8px] bg-[var(--bg-surface)] px-3 py-2 border border-[var(--border-subtle)]">
            <div className="text-[12px] text-[var(--text-muted)]">OCSVM Raw Anomaly</div>
            <div className="font-semibold text-[var(--text-primary)]">{snap.raw_anomaly_score.toFixed(5)}</div>
          </div>
          <div className="rounded-[8px] bg-[var(--bg-surface)] px-3 py-2 border border-[var(--border-subtle)]">
            <div className="text-[12px] text-[var(--text-muted)]">Val Threshold (τ)</div>
            <div className="font-semibold text-[var(--text-primary)]">{snap.applied_threshold_anomaly.toFixed(5)}</div>
          </div>
          <div className="rounded-[8px] bg-[var(--bg-surface)] px-3 py-2 border border-[var(--border-subtle)]">
            <div className="text-[12px] text-[var(--text-muted)]">Empirical Risk Index</div>
            <div className="font-semibold text-[var(--text-primary)]">{snap.composite_risk_score.toFixed(1)} / 100</div>
          </div>
          <div className="rounded-[8px] bg-[var(--bg-surface)] px-3 py-2 border border-[var(--border-subtle)]">
            <div className="text-[12px] text-[var(--text-muted)]">Probability (Calibrated)</div>
            <div className="font-semibold text-[var(--text-secondary)]">Null (One-Class)</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap gap-1.5">
            <Button
              size="sm"
              variant={activeLayer === "statistical" ? "primary" : "outline"}
              onClick={() => setActiveLayer("statistical")}
            >
              <Activity className="h-3.5 w-3.5" /> Layer 1: Statistical
            </Button>
            <Button
              size="sm"
              variant={activeLayer === "sensitivity" ? "primary" : "outline"}
              onClick={() => setActiveLayer("sensitivity")}
            >
              <Cpu className="h-3.5 w-3.5" /> Layer 2: OCSVM Sensitivity
            </Button>
            <Button
              size="sm"
              variant={activeLayer === "graph" ? "primary" : "outline"}
              onClick={() => setActiveLayer("graph")}
            >
              <GitFork className="h-3.5 w-3.5" /> Layer 3: Network &amp; Behaviour
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <RefreshIndicator active={explainQuery.isFetching && !explainQuery.isLoading} label="Refreshing evidence..." />
            <Button
              size="sm"
              variant="outline"
              loading={shapMutation.isPending}
              onClick={() => shapMutation.mutate({ asyncJob: false })}
            >
              {!shapMutation.isPending && <Sparkles className="h-3.5 w-3.5" />}
              {shapMutation.isPending
                ? "Computing KernelSHAP..."
                : expl.shap_evidence?.available
                ? "Recompute KernelSHAP"
                : "Run KernelSHAP"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              title="Run asynchronous KernelSHAP via Supabase background_jobs"
              loading={shapMutation.isPending}
              onClick={() => shapMutation.mutate({ asyncJob: true })}
            >
              {!shapMutation.isPending && <RefreshCw className="h-3.5 w-3.5" />}
              {shapMutation.isPending ? "Queueing..." : "Queue Job"}
            </Button>
          </div>
        </div>
      </div>

      {/* LAYER 1: Statistical Deviations */}
      {activeLayer === "statistical" && (
        <div className="space-y-3">
          <div className="rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-surface)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <h4 className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                <Layers className="h-4 w-4 text-[var(--accent-primary)]" />
                Layer 1 — Statistical Feature Deviations ({expl.statistical_evidence.reference_window})
              </h4>
              <span className="font-mono text-[13px] text-[var(--text-muted)]">
                n = {(expl.statistical_evidence.reference_sample_size ?? 25000).toLocaleString()} normal ref
              </span>
            </div>
            <p className="text-[13px] text-[var(--text-secondary)] mb-2">
              {expl.statistical_evidence.disclaimer}
            </p>

            {statDevs.length > 0 && (
              <PlotlyChart
                ariaSummary="Statistical feature deviation z-scores compared against the normal training reference baseline."
                height={compact ? 230 : 280}
                data={[
                  {
                    type: "bar",
                    orientation: "h",
                    y: [...statDevs].slice(0, 8).reverse().map((d) => d.feature),
                    x: [...statDevs].slice(0, 8).reverse().map((d) => d.z_score),
                    marker: { color: [...statColors].slice(0, 8).reverse() },
                    hovertemplate: "%{y}<br>z = %{x:+.3f}<extra></extra>",
                  },
                ]}
                layout={{
                  margin: { l: compact ? 155 : 195, r: 20, t: 16, b: 36 },
                  xaxis: { title: { text: "Z-Score vs Normal Train Mean" }, zeroline: true },
                  yaxis: { automargin: true },
                }}
              />
            )}
          </div>

          <div className="overflow-x-auto rounded-[8px] border border-[var(--border-primary)]">
            <table className="w-full text-left text-[13px]">
              <thead className="bg-[var(--bg-elevated)] border-b border-[var(--border-primary)] text-[12px] uppercase text-[var(--text-secondary)]">
                <tr>
                  <th className="px-2.5 py-2">Feature</th>
                  <th className="px-2.5 py-2">Unit</th>
                  <th className="px-2.5 py-2 text-right">Observed</th>
                  <th className="px-2.5 py-2 text-right">Normal Mean</th>
                  <th className="px-2.5 py-2 text-right">Normal P95</th>
                  <th className="px-2.5 py-2 text-right">Z-Score</th>
                  <th className="px-2.5 py-2">Coverage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] bg-[var(--bg-surface)] font-mono">
                {statDevs.map((d) => (
                  <tr key={d.feature}>
                    <td className="px-2.5 py-1.5 text-[var(--text-primary)]">{d.feature}</td>
                    <td className="px-2.5 py-1.5 text-[var(--text-muted)] font-sans">{d.unit}</td>
                    <td className="px-2.5 py-1.5 text-right tabular-nums">{d.observed}</td>
                    <td className="px-2.5 py-1.5 text-right tabular-nums text-[var(--text-secondary)]">{d.normal_mean}</td>
                    <td className="px-2.5 py-1.5 text-right tabular-nums text-[var(--text-secondary)]">{d.normal_p95}</td>
                    <td className="px-2.5 py-1.5 text-right tabular-nums font-semibold">
                      {d.z_score >= 0 ? `+${d.z_score}` : d.z_score}
                    </td>
                    <td className="px-2.5 py-1.5 font-sans">
                      <Badge tone={d.data_availability === "available" ? "positive" : "warning"} showIcon={false}>
                        {d.data_availability}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* LAYER 2: Model-Specific OCSVM Sensitivity & Optional KernelSHAP */}
      {activeLayer === "sensitivity" && (
        <div className="space-y-3">
          <div className="rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center justify-between mb-1">
              <h4 className="font-semibold text-[var(--text-primary)]">
                Layer 2A — One-Class SVM Local Perturbation Sensitivity
              </h4>
              <span className="font-mono text-[13px] text-[var(--text-muted)]">
                {expl.model_sensitivity_evidence.computation_ms ?? 0} ms
              </span>
            </div>
            <p className="text-[13px] text-[var(--text-secondary)] mb-2">
              {expl.model_sensitivity_evidence.disclaimer}
            </p>
            {sensTop.length > 0 && (
              <PlotlyChart
                ariaSummary="Signed One-Class SVM anomaly score change when each feature is perturbed to its training median or mode."
                height={compact ? 230 : 270}
                data={[
                  {
                    type: "bar",
                    orientation: "h",
                    y: [...sensTop].reverse().map((s) => s.feature),
                    x: [...sensTop].reverse().map((s) => s.anomaly_delta_vs_median),
                    marker: { color: [...sensColors].reverse() },
                    hovertemplate: "%{y}<br>Δ score = %{x:+.5f}<extra></extra>",
                  },
                ]}
                layout={{
                  margin: { l: compact ? 155 : 195, r: 20, t: 16, b: 36 },
                  xaxis: { title: { text: "Signed Anomaly Score Change vs Train Median" }, zeroline: true },
                  yaxis: { automargin: true },
                }}
              />
            )}
          </div>

          {groupedSens.length > 0 && (
            <div className="rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-surface)] p-4 space-y-2">
              <h5 className="font-semibold text-[var(--text-primary)]">Domain-Grouped Coherent Perturbations</h5>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {groupedSens.map((g) => (
                  <div
                    key={g.feature}
                    className="flex items-center justify-between rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 font-mono text-[13px]"
                  >
                    <span>{g.feature}</span>
                    <span className={g.anomaly_delta_vs_median > 0 ? "text-[var(--status-danger)]" : "text-[var(--accent-primary-text)]"}>
                      {g.anomaly_delta_vs_median >= 0 ? `+${g.anomaly_delta_vs_median}` : g.anomaly_delta_vs_median}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-surface)] p-4 space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="font-semibold text-[var(--text-primary)]">
                Layer 2B — Conditional KernelSHAP Verification
              </h4>
              {expl.shap_evidence?.available && (
                <Badge tone="positive" showIcon={false} className="font-mono">
                  {expl.shap_evidence.latency_ms} ms ({expl.shap_evidence.background_samples} ref pts)
                </Badge>
              )}
            </div>
            {expl.shap_evidence?.available && shapTop.length > 0 ? (
              <>
                <p className="text-[13px] text-[var(--text-secondary)]">
                  {expl.shap_evidence.limitations}
                </p>
                <PlotlyChart
                  ariaSummary="Conditional KernelSHAP signed attributions relative to the deterministic training quantile background."
                  height={230}
                  data={[
                    {
                      type: "bar",
                      orientation: "h",
                      y: [...shapTop].slice(0, 8).reverse().map((s) => s.feature),
                      x: [...shapTop].slice(0, 8).reverse().map((s) => s.shap_value),
                      marker: { color: [...shapColors].slice(0, 8).reverse() },
                    },
                  ]}
                  layout={{
                    margin: { l: compact ? 155 : 210, r: 20, t: 14, b: 36 },
                    xaxis: { title: { text: "KernelSHAP Signed Value" }, zeroline: true },
                    yaxis: { automargin: true },
                  }}
                />
              </>
            ) : (
              <p className="text-[13px] text-[var(--text-secondary)]">
                KernelSHAP runs asynchronously or on demand (~110–850 ms per transaction due to RBF kernel evaluations). Click <b>Run KernelSHAP</b> above to compute conditional Shapley values against persisted training quantile references.
              </p>
            )}
          </div>
        </div>
      )}

      {/* LAYER 3: Behavioural & Causal NetworkX Evidence */}
      {activeLayer === "graph" && (
        <div className="space-y-3">
          <div className="rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-surface)] p-4 space-y-2">
            <h4 className="font-semibold text-[var(--text-primary)]">
              Behavioural Traceable Evidence
            </h4>
            <p className="text-[13px] text-[var(--status-warning)]">
              {expl.behavioural_summary.account_takeover_limitation}
            </p>
            <div className="space-y-2">
              {expl.behavioural_summary.findings.map((f, idx) => (
                <div
                  key={`${f.category}-${idx}`}
                  className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3"
                >
                  <div className="font-semibold text-[var(--text-primary)]">{f.title}</div>
                  <div className="text-[13px] text-[var(--text-secondary)] mt-0.5">{f.evidence}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-surface)] p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-semibold text-[var(--text-primary)]">
                Layer 3 — Causal Historical NetworkX Context
              </h4>
              {graphEv.sender_summary?.db_id && (
                <Link
                  href={`/graph?seed=${encodeURIComponent(graphEv.sender_summary.db_id)}`}
                  className="inline-flex items-center gap-1 text-[13px] font-medium text-[var(--accent-primary-text)] hover:underline"
                >
                  Open Associated Network in 2D/3D Graph <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 font-mono text-[13px]">
              {[
                { role: "Sender", s: graphEv.sender_summary },
                { role: "Receiver", s: graphEv.receiver_summary },
              ].map(
                ({ role, s }) =>
                  s && (
                    <div
                      key={role}
                      className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 space-y-1"
                    >
                      <div className="font-semibold text-[var(--text-primary)]">
                        {role}: {s.account_key}
                      </div>
                      <div className="text-[var(--text-secondary)]">
                        Risk {Number(s.risk_score).toFixed(1)} | Comm {s.community_id ?? "N/A"} | PR{" "}
                        {Number(s.pagerank_score).toExponential(2)}
                      </div>
                      <div className="text-[var(--text-muted)]">
                        In-deg {s.in_degree_window} | Out-deg {s.out_degree_window}
                      </div>
                    </div>
                  )
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--text-muted)] font-mono">
              <span>Scope: {graphEv.visible_nodes} nodes, {graphEv.visible_edges} directed edges</span>
              <span>Snapshot &le; {graphEv.historical_snapshot_timestamp.slice(0, 19)}Z | Truncated: {String(graphEv.truncated)}</span>
            </div>
            <p className="text-[13px] text-[var(--text-secondary)]">{graphEv.limitations}</p>
          </div>
        </div>
      )}

      {/* Explicit Limitations Disclosure */}
      <div className="rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-elevated)] p-4 space-y-2">
        <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
          <AlertTriangle className="h-4 w-4 text-[var(--status-warning)]" />
          Model Interpretation Limitations &amp; Epistemic Scope
        </div>
        <ul className="list-disc pl-4 space-y-1 text-[13px] text-[var(--text-secondary)]">
          {expl.limitations.map((lim, i) => (
            <li key={i}>{lim}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
