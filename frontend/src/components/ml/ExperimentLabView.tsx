"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Database,
  FlaskConical,
  Play,
} from "lucide-react";
import { useTheme } from "@/components/providers/AppProviders";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonVariants } from "@/components/ui/Button";
import { EmptyState, ErrorState, useToast } from "@/components/ui/FeedbackStates";
import { ProgressLoader, RefreshIndicator, SkeletonList, SkeletonTable } from "@/components/shared/loading";
import { Input } from "@/components/ui/Input";
import {
  PanelBody,
  PanelHeader,
  PanelTitle,
  SurfacePanel,
} from "@/components/ui/SurfacePanel";
import { backendApi } from "@/lib/api/client";
import { platformApi } from "@/lib/api/platform";
import type { ComparedModelDTO } from "@/types/platform";

export function ExperimentLabView() {
  const { user } = useTheme();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const [promotingId, setPromotingId] = useState<string | null>(null);
  const [trainForm, setTrainForm] = useState({
    name: "Custom OCSVM Experiment",
    algorithm: "one_class_svm" as "one_class_svm" | "isolation_forest" | "lof",
    feature_tier: "tier3_graph" as "tier1_tx" | "tier2_behaviour" | "tier3_graph",
    normal_sample_limit: 5000,
    random_seed: 42,
  });

  const datasetsQuery = useQuery({
    queryKey: ["datasets", "ml-lab"],
    queryFn: () => backendApi.listDatasets(),
    enabled: Boolean(user),
  });

  const compareQuery = useQuery({
    queryKey: ["ml", "compare", user?.id],
    queryFn: () => platformApi.compareExperiments(),
    enabled: Boolean(user),
  });

  const experimentsQuery = useQuery({
    queryKey: ["ml", "experiments", user?.id],
    queryFn: () => platformApi.listExperiments(1, 20),
    enabled: Boolean(user),
    refetchInterval: (q) => {
      const rows = (q.state.data?.items ?? []) as Array<{ status?: string }>;
      const hasActive = rows.some((r) => r.status === "queued" || r.status === "running");
      return hasActive ? 3000 : false;
    },
  });

  const activeDataset = datasetsQuery.data?.items?.[0];
  const models: ComparedModelDTO[] = useMemo(
    () => compareQuery.data?.models ?? [],
    [compareQuery.data?.models]
  );

  const trainMutation = useMutation({
    mutationFn: () =>
      platformApi.launchExperiment({
        ...trainForm,
        normal_sample_limit: Math.min(50000, Math.max(500, trainForm.normal_sample_limit || 5000)),
        dataset_id: activeDataset?.id,
      }),
    onSuccess: (res) => {
      pushToast({
        title: "Training job queued",
        description: `Experiment ${res.experiment_id} queued cleanly in FastAPI worker.`,
        tone: "positive",
      });
      void queryClient.invalidateQueries({ queryKey: ["ml"] });
    },
    onError: (err) => {
      pushToast({
        title: "Training launch failed",
        description: err instanceof Error ? err.message : "Error",
        tone: "danger",
      });
    },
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

  return (
    <div className="space-y-6">
      {/* Navigation Links to Dataset Management & Scientific Evaluation */}
      <SurfacePanel>
        <PanelBody className="py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[14px] font-medium text-[var(--text-primary)]">
              Active Training Dataset:{" "}
              <span className="font-semibold">
                {activeDataset?.name ?? "Loading dataset..."}
              </span>
            </p>
            <p className="text-[13px] text-[var(--text-secondary)]">
              One-Class SVM (core) alongside Isolation Forest &amp; Local Outlier Factor benchmarks fitted strictly on benign training samples.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/datasets"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <Database className="h-3.5 w-3.5" />
              Dataset Management
            </Link>
            <Link
              href="/evaluation"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Model Evaluation
            </Link>
          </div>
        </PanelBody>
      </SurfacePanel>

      {/* Experiment Configurator & Launcher + Persisted Job Log */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <SurfacePanel className="xl:col-span-6">
          <PanelHeader>
            <div className="flex items-center gap-2">
              <FlaskConical
                className="h-[18px] w-[18px] text-[var(--accent-primary-text)]"
                aria-hidden="true"
              />
              <PanelTitle>Launch Controlled Experiment</PanelTitle>
            </div>
            <Badge tone="neutral" className="font-mono">
              Cap: 50,000 normal samples
            </Badge>
          </PanelHeader>
          <PanelBody className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              <div>
                <label htmlFor="exp-name-input" className="block mb-1.5 text-[14px] font-medium text-[var(--text-secondary)]">
                  Experiment Name
                </label>
                <Input
                  id="exp-name-input"
                  value={trainForm.name}
                  onChange={(e) =>
                    setTrainForm({ ...trainForm, name: e.target.value })
                  }
                />
              </div>
              <div>
                <label htmlFor="exp-budget-input" className="block mb-1.5 text-[14px] font-medium text-[var(--text-secondary)]">
                  Normal Sample Budget
                </label>
                <Input
                  id="exp-budget-input"
                  type="number"
                  min={500}
                  max={50000}
                  step={500}
                  value={trainForm.normal_sample_limit === 0 ? "" : trainForm.normal_sample_limit}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (raw === "") {
                      setTrainForm({ ...trainForm, normal_sample_limit: 0 });
                      return;
                    }
                    const parsed = Number(raw);
                    if (Number.isFinite(parsed)) {
                      setTrainForm({
                        ...trainForm,
                        normal_sample_limit: Math.min(50000, Math.max(0, Math.trunc(parsed))),
                      });
                    }
                  }}
                  onBlur={() =>
                    setTrainForm((prev) => ({
                      ...prev,
                      normal_sample_limit: Math.min(50000, Math.max(500, prev.normal_sample_limit || 5000)),
                    }))
                  }
                  className="font-mono"
                />
              </div>
              <div>
                <label htmlFor="exp-algorithm-select" className="block mb-1.5 text-[14px] font-medium text-[var(--text-secondary)]">
                  Algorithm
                </label>
                <select
                  id="exp-algorithm-select"
                  aria-label="Training algorithm"
                  value={trainForm.algorithm}
                  onChange={(e) =>
                    setTrainForm({
                      ...trainForm,
                      algorithm: e.target.value as typeof trainForm.algorithm,
                    })
                  }
                  className="h-11 w-full rounded-[8px] border border-[var(--border-interactive)] bg-[var(--bg-secondary)] px-3.5 text-[15px] text-[var(--text-primary)]"
                >
                  <option value="one_class_svm">One-Class SVM</option>
                  <option value="isolation_forest">Isolation Forest</option>
                  <option value="lof">LOF (novelty=True)</option>
                </select>
              </div>
              <div>
                <label htmlFor="exp-tier-select" className="block mb-1.5 text-[14px] font-medium text-[var(--text-secondary)]">
                  Feature Tier
                </label>
                <select
                  id="exp-tier-select"
                  aria-label="Feature engineering tier"
                  value={trainForm.feature_tier}
                  onChange={(e) =>
                    setTrainForm({
                      ...trainForm,
                      feature_tier: e.target.value as typeof trainForm.feature_tier,
                    })
                  }
                  className="h-11 w-full rounded-[8px] border border-[var(--border-interactive)] bg-[var(--bg-secondary)] px-3.5 text-[15px] text-[var(--text-primary)]"
                >
                  <option value="tier1_tx">Tier 1 (Tx Only)</option>
                  <option value="tier2_behaviour">Tier 2 (+ Behaviour)</option>
                  <option value="tier3_graph">Tier 3 (+ NetworkX Graph)</option>
                </select>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
              <Button
                variant="primary"
                size="md"
                loading={trainMutation.isPending}
                disabled={!activeDataset}
                onClick={() => trainMutation.mutate()}
              >
                {!trainMutation.isPending && <Play className="h-4 w-4" />}
                {trainMutation.isPending ? "Starting Training..." : "Queue Training Run"}
              </Button>
            </div>
          </PanelBody>
        </SurfacePanel>

        <SurfacePanel className="xl:col-span-6">
          <PanelHeader>
            <div className="flex items-center gap-2.5">
              <PanelTitle>Experiment Execution Runs</PanelTitle>
              <RefreshIndicator
                active={experimentsQuery.isFetching && !experimentsQuery.isLoading}
                label="Polling runs..."
              />
            </div>
            <span className="font-mono text-[13px] text-[var(--text-muted)]">
              {(experimentsQuery.data?.total ?? 0).toLocaleString()} total
            </span>
          </PanelHeader>
          <PanelBody>
            {experimentsQuery.isLoading ? (
              <SkeletonList items={3} />
            ) : (experimentsQuery.data?.items.length ?? 0) === 0 ? (
              <EmptyState
                icon={FlaskConical}
                title="No training runs logged"
                description="Launch an experiment on the left to queue background training."
              />
            ) : (
              <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                {experimentsQuery.data?.items.map((exp) => {
                  const statusStr = String(exp.status);
                  const activeRun = statusStr === "queued" || statusStr === "running";
                  const pctNum =
                    typeof exp.progress_pct === "number" && exp.progress_pct > 0 && exp.progress_pct < 100
                      ? exp.progress_pct
                      : undefined;
                  return (
                    <div
                      key={String(exp.id)}
                      className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-[14px] font-medium text-[var(--text-primary)]">
                            {String(exp.name)}
                          </p>
                          <p className="font-mono text-[12px] text-[var(--text-muted)]">
                            {String(exp.algorithm)} · {String(exp.feature_tier)} ·{" "}
                            {Number(exp.normal_sample_limit ?? 0).toLocaleString()} samples
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge
                            tone={
                              exp.status === "completed"
                                ? "positive"
                                : exp.status === "failed"
                                ? "critical"
                                : "warning"
                            }
                          >
                            {statusStr}
                          </Badge>
                          {Boolean(exp.model_is_active) && (
                            <Badge tone="accent">Active Model</Badge>
                          )}
                        </div>
                      </div>
                      {activeRun && (
                        <ProgressLoader
                          value={pctNum}
                          indeterminate={pctNum === undefined}
                          label={statusStr === "queued" ? "Queued in FastAPI worker" : "Fitting model"}
                          detail={pctNum !== undefined ? `${pctNum}%` : "Training in progress"}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </PanelBody>
        </SurfacePanel>
      </div>

      {/* Model Versions & Active Model Promotion */}
      <SurfacePanel>
        <PanelHeader>
          <div>
            <PanelTitle>Trained Model Versions &amp; Active Registry</PanelTitle>
            <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
              Promote any validated model version to serve operational inference, transaction replay, and XAI dossiers.
            </p>
          </div>
          <Link
            href="/evaluation"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Inspect Detailed PR Curves &amp; Metrics
          </Link>
        </PanelHeader>
        <PanelBody>
          {compareQuery.isLoading ? (
            <SkeletonTable rows={5} columns={5} />
          ) : compareQuery.isError ? (
            <ErrorState
              title="Unable to load registered models"
              message="Check FastAPI connectivity."
              onRetry={() => void compareQuery.refetch()}
            />
          ) : models.length === 0 ? (
            <EmptyState
              icon={FlaskConical}
              title="No trained model versions available"
              description="Run or queue a training experiment above."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[14px]">
                <thead>
                  <tr className="border-b border-[var(--border-primary)] text-[13px] font-semibold text-[var(--text-secondary)]">
                    <th className="h-12 pr-3">Experiment / Version</th>
                    <th className="h-12 px-3">Algorithm &amp; Tier</th>
                    <th className="h-12 px-3 text-right">Test AP</th>
                    <th className="h-12 px-3 text-right">Train Runtime</th>
                    <th className="h-12 pl-3 text-right">Status / Promote</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {models.map((m) => (
                    <tr key={m.model_id} className="hover:bg-[var(--nav-hover-bg)]">
                      <td className="py-3.5 pr-3">
                        <div className="font-medium text-[var(--text-primary)]">{m.name}</div>
                        <div className="font-mono text-[12px] text-[var(--text-muted)]">
                          {m.version_tag}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 font-mono text-[13px]">
                        {m.algorithm} / {m.feature_tier}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums font-semibold">
                        {m.evaluations.test
                          ? m.evaluations.test.average_precision.toFixed(5)
                          : "—"}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums">
                        {m.train_runtime_sec?.toFixed(1)}s
                      </td>
                      <td className="py-3.5 pl-3 text-right">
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
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </PanelBody>
      </SurfacePanel>
    </div>
  );
}
