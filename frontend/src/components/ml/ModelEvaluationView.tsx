"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChartNoAxesCombined, CheckCircle2, Database, FlaskConical } from "lucide-react";
import { PlotlyChart } from "@/components/charts/PlotlyChart";
import { useTheme } from "@/components/providers/AppProviders";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonVariants } from "@/components/ui/Button";
import { EmptyState, ErrorState, useToast } from "@/components/ui/FeedbackStates";
import { RefreshIndicator, SkeletonChart, SkeletonTable } from "@/components/shared/loading";
import {
  PanelBody,
  PanelHeader,
  PanelTitle,
  SurfacePanel,
} from "@/components/ui/SurfacePanel";
import { platformApi } from "@/lib/api/platform";
import { getChartPalette } from "@/lib/theme/palette";
import type { ComparedModelDTO, EvaluationSplitDTO } from "@/types/platform";

export function ModelEvaluationView() {
  const { user, theme } = useTheme();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const [evalSplit, setEvalSplit] = useState<"test" | "validation" | "unseen_typology">("test");
  const [selectedModelId, setSelectedModelId] = useState<string>("");
  const [promotingId, setPromotingId] = useState<string | null>(null);

  const compareQuery = useQuery({
    queryKey: ["ml", "compare", user?.id],
    queryFn: () => platformApi.compareExperiments(),
    enabled: Boolean(user),
  });

  const models: ComparedModelDTO[] = useMemo(
    () => compareQuery.data?.models ?? [],
    [compareQuery.data?.models]
  );

  const focusedModel = useMemo(() => {
    if (!models.length) return undefined;
    return (
      models.find((m) => m.model_id === selectedModelId) ??
      models.find((m) => m.is_active) ??
      models[0]
    );
  }, [models, selectedModelId]);

  const focusedEvalQuery = useQuery({
    queryKey: ["ml", "model-eval", focusedModel?.model_id],
    queryFn: () => platformApi.getModelEvaluations(focusedModel!.model_id),
    enabled: Boolean(focusedModel?.model_id),
  });

  const activateMutation = useMutation({
    mutationFn: (modelId: string) => {
      setPromotingId(modelId);
      return platformApi.activateModel(modelId);
    },
    onSettled: () => setPromotingId(null),
    onSuccess: (res) => {
      pushToast({
        title: "Active model promoted",
        description: `${res.version_tag} is now active for scoring & replay.`,
        tone: "positive",
      });
      void queryClient.invalidateQueries({ queryKey: ["ml"] });
      void queryClient.invalidateQueries({ queryKey: ["analytics"] });
    },
  });

  const palette = getChartPalette(theme).modelSeries;
  const focusedSplits = focusedEvalQuery.data?.evaluations as
    | Record<string, EvaluationSplitDTO>
    | undefined;
  const focusedEval = focusedSplits?.[evalSplit];
  const cm = focusedEval?.confusion_matrix;

  return (
    <div className="space-y-6">
      {/* Navigation Links & Methodology Reminder */}
      <SurfacePanel>
        <PanelBody className="py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-2.5">
            <ChartNoAxesCombined
              className="h-5 w-5 mt-0.5 shrink-0 text-[var(--accent-primary-text)]"
              aria-hidden="true"
            />
            <div>
              <p className="text-[14px] font-medium text-[var(--text-primary)]">
                Chronological Feature-Tier Ablation &amp; Benchmark Evaluation
              </p>
              <p className="text-[13px] text-[var(--text-secondary)]">
                Evaluated on identical held-out partitions. One-Class SVM anomaly margins are uncalibrated decision distances — not fraud probabilities.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/datasets"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <Database className="h-3.5 w-3.5" />
              Dataset Management
            </Link>
            <Link
              href="/ml-lab"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <FlaskConical className="h-3.5 w-3.5" />
              ML Laboratory
            </Link>
          </div>
        </PanelBody>
      </SurfacePanel>

      {/* Comparative Model Evaluation Matrix */}
      <SurfacePanel>
        <PanelHeader>
          <div>
            <PanelTitle>Comparative Model Evaluation Matrix ({evalSplit})</PanelTitle>
            <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
              Unbiased comparison across Tier 1 (Tx), Tier 2 (+Behaviour), Tier 3 (+NetworkX Graph), Isolation Forest, and LOF.
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-1">
            {(["validation", "test", "unseen_typology"] as const).map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => setEvalSplit(sp)}
                className={`px-3 py-1.5 text-[12px] font-mono rounded-[6px] cursor-pointer ${
                  evalSplit === sp
                    ? "bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] font-semibold"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {sp}
              </button>
            ))}
          </div>
        </PanelHeader>
        <PanelBody>
          {compareQuery.isLoading ? (
            <SkeletonTable rows={6} columns={9} />
          ) : compareQuery.isError ? (
            <ErrorState
              title="Unable to load ML comparisons"
              message="Check FastAPI connection."
              onRetry={() => void compareQuery.refetch()}
            />
          ) : models.length === 0 ? (
            <EmptyState
              icon={FlaskConical}
              title="No completed ML experiments yet"
              description="Train or queue an experiment in ML Laboratory to view evaluation metrics."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[14px]">
                <thead>
                  <tr className="border-b border-[var(--border-primary)] text-[13px] font-semibold text-[var(--text-secondary)]">
                    <th className="h-12 pr-3">Experiment / Version</th>
                    <th className="h-12 px-3">Algorithm &amp; Tier</th>
                    <th className="h-12 px-3 text-right">AP (PR-AUC)</th>
                    <th className="h-12 px-3 text-right">Precision</th>
                    <th className="h-12 px-3 text-right">Recall</th>
                    <th className="h-12 px-3 text-right">F1</th>
                    <th className="h-12 px-3 text-right">FPR</th>
                    <th className="h-12 px-3 text-right">P@500</th>
                    <th className="h-12 px-3 text-right">Train (s)</th>
                    <th className="h-12 pl-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {models.map((m) => {
                    const ev = m.evaluations[evalSplit];
                    const selected = focusedModel?.model_id === m.model_id;
                    return (
                      <tr
                        key={m.model_id}
                        onClick={() => setSelectedModelId(m.model_id)}
                        className={`cursor-pointer ${
                          selected ? "bg-[var(--nav-active-bg)]" : "hover:bg-[var(--nav-hover-bg)]"
                        }`}
                      >
                        <td className="py-3.5 pr-3">
                          <div className="font-medium text-[var(--text-primary)]">{m.name}</div>
                          <div className="font-mono text-[12px] text-[var(--text-muted)]">{m.version_tag}</div>
                        </td>
                        <td className="py-3.5 px-3 font-mono text-[13px]">
                          {m.algorithm} / {m.feature_tier}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold">
                          {ev ? ev.average_precision.toFixed(5) : "—"}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">
                          {ev ? ev.precision_score.toFixed(5) : "—"}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">
                          {ev ? ev.recall_score.toFixed(5) : "—"}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">
                          {ev ? ev.f1_score.toFixed(5) : "—"}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">
                          {ev ? ev.fpr.toFixed(5) : "—"}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">
                          {ev?.precision_at_k?.["500"] !== undefined
                            ? ev.precision_at_k["500"].toFixed(4)
                            : "—"}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">
                          {m.train_runtime_sec?.toFixed(1)}s
                        </td>
                        <td className="py-3 pl-3 text-right" onClick={(e) => e.stopPropagation()}>
                          {m.is_active ? (
                            <Badge tone="positive">
                              <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                              Active
                            </Badge>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              loading={promotingId === m.model_id}
                              disabled={activateMutation.isPending}
                              onClick={() => activateMutation.mutate(m.model_id)}
                            >
                              {promotingId === m.model_id ? "Promoting..." : "Promote"}
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </PanelBody>
      </SurfacePanel>

      {/* PR Curves, Confusion Matrix & Unseen Typology Recall Breakdown */}
      {models.length > 0 && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
          <SurfacePanel className="xl:col-span-6 flex flex-col">
            <PanelHeader>
              <PanelTitle>Average Precision &amp; Precision@500 Comparison</PanelTitle>
            </PanelHeader>
            <PanelBody>
              <PlotlyChart
                height={300}
                ariaSummary="Grouped bar chart comparing Average Precision and Precision at 500 across trained models."
                data={[
                  {
                    x: models.map((m) =>
                      m.name.replace("Benchmark: ", "").replace("One-Class SVM ", "OCSVM ")
                    ),
                    y: models.map((m) => m.evaluations[evalSplit]?.average_precision ?? 0),
                    type: "bar",
                    name: "Average Precision",
                    marker: { color: palette[0] },
                  },
                  {
                    x: models.map((m) =>
                      m.name.replace("Benchmark: ", "").replace("One-Class SVM ", "OCSVM ")
                    ),
                    y: models.map((m) => m.evaluations[evalSplit]?.precision_at_k?.["500"] ?? 0),
                    type: "bar",
                    name: "Precision@500",
                    marker: { color: palette[1] },
                  },
                ]}
                layout={{
                  barmode: "group",
                  margin: { l: 56, r: 16, t: 40, b: 92 },
                  legend: { orientation: "h", x: 0, y: 1.15 },
                  xaxis: { tickangle: -18, automargin: true },
                }}
              />
            </PanelBody>
          </SurfacePanel>

          <SurfacePanel className="xl:col-span-6 flex flex-col">
            <PanelHeader>
              <div className="flex items-center gap-2.5">
                <PanelTitle>
                  Focused Model Diagnostics: {focusedModel?.version_tag ?? "Select a row"}
                </PanelTitle>
                <RefreshIndicator
                  active={focusedEvalQuery.isFetching && !focusedEvalQuery.isLoading}
                  label="Loading curves..."
                />
              </div>
            </PanelHeader>
            <PanelBody className="space-y-4">
              {focusedEvalQuery.isLoading ? (
                <SkeletonChart variant="line" height={220} />
              ) : (
                focusedEval?.pr_curve_points && (
                  <PlotlyChart
                  height={220}
                  ariaSummary="Precision-recall curve for the selected model."
                  data={[
                    {
                      x: focusedEval.pr_curve_points.recall,
                      y: focusedEval.pr_curve_points.precision,
                      type: "scatter",
                      mode: "lines",
                      name: focusedModel?.algorithm ?? "Model",
                      line: { color: palette[0], width: 2.5 },
                    },
                  ]}
                  layout={{
                    xaxis: { title: { text: "Recall" } },
                    yaxis: { title: { text: "Precision" } },
                    margin: { l: 54, r: 18, t: 18, b: 44 },
                  }}
                />
                )
              )}

              {cm && (
                <div className="grid grid-cols-4 divide-x divide-[var(--border-subtle)] rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] font-mono text-[13px]">
                  <div className="p-3">
                    <span className="text-[12px] text-[var(--text-muted)] block">TP</span>
                    <span className="font-semibold text-[var(--status-positive)]">{cm.tp.toLocaleString()}</span>
                  </div>
                  <div className="p-3">
                    <span className="text-[12px] text-[var(--text-muted)] block">FP</span>
                    <span className="font-semibold text-[var(--status-warning)]">{cm.fp.toLocaleString()}</span>
                  </div>
                  <div className="p-3">
                    <span className="text-[12px] text-[var(--text-muted)] block">FN</span>
                    <span className="font-semibold text-[var(--status-danger)]">{cm.fn.toLocaleString()}</span>
                  </div>
                  <div className="p-3">
                    <span className="text-[12px] text-[var(--text-muted)] block">TN</span>
                    <span className="font-semibold">{cm.tn.toLocaleString()}</span>
                  </div>
                </div>
              )}

              {focusedEval?.typology_breakdown && (
                <div className="space-y-2">
                  <p className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[var(--text-muted)]">
                    Unseen AML Typology Recall Breakdown
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[12px] font-mono">
                    {Object.entries(focusedEval.typology_breakdown).map(([typ, st]) => (
                      <div
                        key={typ}
                        className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2.5 py-2"
                      >
                        <div className="text-[var(--text-primary)] truncate">{typ}</div>
                        <div className="text-[var(--text-secondary)]">
                          {st.detected}/{st.count} ({(st.recall * 100).toFixed(1)}%)
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </PanelBody>
          </SurfacePanel>
        </div>
      )}
    </div>
  );
}
