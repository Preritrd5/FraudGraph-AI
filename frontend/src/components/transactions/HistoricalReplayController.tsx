"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Pause,
  Play,
  PlayCircle,
  Plus,
  RotateCcw,
  Square,
} from "lucide-react";
import { useTheme } from "@/components/providers/AppProviders";
import { Badge } from "@/components/ui/Badge";
import { Button, buttonVariants } from "@/components/ui/Button";
import { ProgressBar, useToast } from "@/components/ui/FeedbackStates";
import { RefreshIndicator } from "@/components/shared/loading";
import {
  PanelBody,
  PanelHeader,
  PanelTitle,
  SurfacePanel,
} from "@/components/ui/SurfacePanel";
import { platformApi } from "@/lib/api/platform";
import type { ReplaySessionDTO } from "@/types/platform";

export function HistoricalReplayController({
  variant = "full",
  suggestedStartRow = 0,
}: {
  variant?: "banner" | "full";
  suggestedStartRow?: number;
}) {
  const { user } = useTheme();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();
  const [batchSize, setBatchSize] = useState<number>(500);
  const [initialSpeed, setInitialSpeed] = useState<number>(5);
  const [pendingAction, setPendingAction] = useState<
    "create" | "start" | "pause" | "resume" | "stop" | "reset" | null
  >(null);

  const summaryQuery = useQuery({
    queryKey: ["analytics", "summary", user?.id],
    queryFn: () => platformApi.getAnalyticsSummary(),
    enabled: Boolean(user),
    staleTime: 25_000,
  });

  const replaySessionsQuery = useQuery({
    queryKey: ["replay", "sessions", user?.id],
    queryFn: () => platformApi.listReplaySessions(),
    enabled: Boolean(user),
    refetchInterval: (q) => {
      const first = q.state.data?.[0];
      return first?.status === "running" ? 1500 : false;
    },
  });

  const activeSession: ReplaySessionDTO | undefined =
    replaySessionsQuery.data?.[0];
  const activeDatasetId = summaryQuery.data?.dataset?.id;

  const replayMutation = useMutation({
    mutationFn: async (
      action: "create" | "start" | "pause" | "resume" | "stop" | "reset"
    ) => {
      setPendingAction(action);
      if (action === "create") {
        if (!activeDatasetId) throw new Error("No active dataset loaded.");
        const startIdx = Math.max(0, suggestedStartRow);
        return platformApi.createReplaySession({
          dataset_id: activeDatasetId,
          speed_multiplier: initialSpeed,
          start_row_index: startIdx,
          end_row_index: startIdx + batchSize,
        });
      }
      if (!activeSession) throw new Error("No replay session found.");
      if (action === "start") return platformApi.startReplay(activeSession.id);
      if (action === "pause") return platformApi.pauseReplay(activeSession.id);
      if (action === "resume") return platformApi.resumeReplay(activeSession.id);
      if (action === "stop") return platformApi.stopReplay(activeSession.id);
      return platformApi.resetReplay(activeSession.id);
    },
    onSettled: () => setPendingAction(null),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["replay"] });
      void queryClient.invalidateQueries({ queryKey: ["transactions"] });
      void queryClient.invalidateQueries({ queryKey: ["alerts"] });
      void queryClient.invalidateQueries({ queryKey: ["analytics"] });
    },
    onError: (err) => {
      pushToast({
        title: "Replay command rejected",
        description: err instanceof Error ? err.message : "Action failed",
        tone: "danger",
      });
    },
  });

  const speedMutation = useMutation({
    mutationFn: (speed: number) =>
      platformApi.setReplaySpeed(activeSession!.id, speed),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["replay"] });
    },
    onError: (err) => {
      pushToast({
        title: "Speed adjustment failed",
        description: err instanceof Error ? err.message : "Error",
        tone: "danger",
      });
    },
  });

  const replayPct = useMemo(() => {
    if (!activeSession) return 0;
    const span = Math.max(
      1,
      activeSession.end_row_index - activeSession.start_row_index + 1
    );
    return Math.min(
      100,
      Math.round((activeSession.processed_count / span) * 100)
    );
  }, [activeSession]);

  if (variant === "banner") {
    return (
      <SurfacePanel>
        <PanelBody className="py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <PlayCircle
              className="h-5 w-5 shrink-0 text-[var(--accent-primary-text)]"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[15px] font-semibold text-[var(--text-primary)]">
                  Historical Transaction Replay
                </span>
                <Badge
                  tone={activeSession?.status === "running" ? "positive" : "accent"}
                >
                  {activeSession ? `Session: ${activeSession.status}` : "Ready"}
                </Badge>
              </div>
              <p className="text-[13px] text-[var(--text-secondary)]">
                {activeSession
                  ? `Processed ${activeSession.processed_count.toLocaleString()} records (${replayPct}%) · ${activeSession.alerts_generated.toLocaleString()} alerts flagged`
                  : "Simulated chronological transaction stream from IBM AML HI-Small records."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {activeSession &&
              (activeSession.status === "idle" ||
                activeSession.status === "stopped") && (
                <Button
                  variant="outline"
                  size="sm"
                  loading={pendingAction === "start"}
                  disabled={replayMutation.isPending}
                  onClick={() => replayMutation.mutate("start")}
                >
                  {pendingAction !== "start" && <Play className="h-3.5 w-3.5" />}
                  {pendingAction === "start" ? "Starting..." : "Start Replay"}
                </Button>
              )}
            {activeSession?.status === "paused" && (
              <Button
                variant="outline"
                size="sm"
                loading={pendingAction === "resume"}
                disabled={replayMutation.isPending}
                onClick={() => replayMutation.mutate("resume")}
              >
                {pendingAction !== "resume" && <Play className="h-3.5 w-3.5" />}
                {pendingAction === "resume" ? "Resuming..." : "Resume"}
              </Button>
            )}
            {activeSession?.status === "running" && (
              <Button
                variant="secondary"
                size="sm"
                loading={pendingAction === "pause"}
                disabled={replayMutation.isPending}
                onClick={() => replayMutation.mutate("pause")}
              >
                {pendingAction !== "pause" && <Pause className="h-3.5 w-3.5" />}
                {pendingAction === "pause" ? "Pausing..." : "Pause"}
              </Button>
            )}
            <Link
              href="/transactions/replay"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Open Replay Studio
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </PanelBody>
      </SurfacePanel>
    );
  }

  return (
    <SurfacePanel>
      <PanelHeader>
        <div>
          <PanelTitle>Historical Transaction Replay Controller</PanelTitle>
          <p className="text-[14px] text-[var(--text-secondary)] mt-0.5">
            Simulated chronological streaming against persisted Supabase records (not a live banking feed; reset clears replay cursor only).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <RefreshIndicator
            active={replaySessionsQuery.isFetching && !replaySessionsQuery.isLoading}
            label="Syncing replay..."
          />
          <Badge
            tone={activeSession?.status === "running" ? "positive" : "accent"}
            className="font-mono uppercase"
          >
            {activeSession ? `Session: ${activeSession.status}` : "No Replay Session"}
          </Badge>
        </div>
      </PanelHeader>
      <PanelBody className="space-y-4">
        {!activeSession && (
          <div className="flex flex-wrap items-end gap-4 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4">
            <label className="space-y-1.5">
              <span className="block text-[13px] font-medium text-[var(--text-secondary)]">
                Chronological Batch Window
              </span>
              <select
                aria-label="Replay batch window size"
                value={batchSize}
                onChange={(e) => setBatchSize(Number(e.target.value))}
                className="h-11 rounded-[8px] border border-[var(--border-interactive)] bg-[var(--bg-surface)] px-3.5 text-[14px] text-[var(--text-primary)]"
              >
                <option value={250}>250 transactions</option>
                <option value={500}>500 transactions</option>
                <option value={1000}>1,000 transactions</option>
                <option value={2000}>2,000 transactions</option>
              </select>
            </label>
            <label className="space-y-1.5">
              <span className="block text-[13px] font-medium text-[var(--text-secondary)]">
                Initial Replay Speed
              </span>
              <select
                aria-label="Initial replay speed"
                value={initialSpeed}
                onChange={(e) => setInitialSpeed(Number(e.target.value))}
                className="h-11 rounded-[8px] border border-[var(--border-interactive)] bg-[var(--bg-surface)] px-3.5 text-[14px] text-[var(--text-primary)]"
              >
                {[1, 2, 5, 10, 25].map((sp) => (
                  <option key={sp} value={sp}>
                    {sp}x speed
                  </option>
                ))}
              </select>
            </label>
            <Button
              variant="primary"
              size="md"
              loading={pendingAction === "create"}
              disabled={!activeDatasetId || replayMutation.isPending}
              onClick={() => replayMutation.mutate("create")}
            >
              {pendingAction !== "create" && <Plus className="h-4 w-4" />}
              {pendingAction === "create" ? "Initializing Session..." : "Create Replay Session"}
            </Button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            {activeSession && (
              <>
                {(activeSession.status === "idle" ||
                  activeSession.status === "stopped") && (
                  <Button
                    variant="primary"
                    size="sm"
                    loading={pendingAction === "start"}
                    disabled={replayMutation.isPending}
                    onClick={() => replayMutation.mutate("start")}
                  >
                    {pendingAction !== "start" && <Play className="h-3.5 w-3.5" />}
                    {pendingAction === "start" ? "Starting..." : "Start"}
                  </Button>
                )}
                {(activeSession.status === "completed" ||
                  activeSession.status === "failed") && (
                  <Button
                    variant="primary"
                    size="sm"
                    loading={pendingAction === "create"}
                    disabled={replayMutation.isPending || !activeDatasetId}
                    onClick={() => replayMutation.mutate("create")}
                  >
                    {pendingAction !== "create" && <Plus className="h-3.5 w-3.5" />}
                    {pendingAction === "create" ? "Creating..." : "New Session"}
                  </Button>
                )}
                {activeSession.status === "paused" && (
                  <Button
                    variant="primary"
                    size="sm"
                    loading={pendingAction === "resume"}
                    disabled={replayMutation.isPending}
                    onClick={() => replayMutation.mutate("resume")}
                  >
                    {pendingAction !== "resume" && <Play className="h-3.5 w-3.5" />}
                    {pendingAction === "resume" ? "Resuming..." : "Resume"}
                  </Button>
                )}
                {activeSession.status === "running" && (
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={pendingAction === "pause"}
                    disabled={replayMutation.isPending}
                    onClick={() => replayMutation.mutate("pause")}
                  >
                    {pendingAction !== "pause" && <Pause className="h-3.5 w-3.5" />}
                    {pendingAction === "pause" ? "Pausing..." : "Pause"}
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  loading={pendingAction === "stop"}
                  disabled={
                    replayMutation.isPending ||
                    (activeSession.status !== "running" &&
                      activeSession.status !== "paused")
                  }
                  onClick={() => replayMutation.mutate("stop")}
                >
                  {pendingAction !== "stop" && <Square className="h-3.5 w-3.5" />}
                  {pendingAction === "stop" ? "Stopping..." : "Stop"}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  loading={pendingAction === "reset"}
                  disabled={replayMutation.isPending}
                  onClick={() => replayMutation.mutate("reset")}
                >
                  {pendingAction !== "reset" && <RotateCcw className="h-3.5 w-3.5" />}
                  {pendingAction === "reset" ? "Resetting..." : "Reset"}
                </Button>
              </>
            )}
          </div>

          {activeSession && (
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5 text-[13px]">
                <span className="text-[var(--text-secondary)] mr-1">Speed:</span>
                {[1, 2, 5, 10, 25].map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => speedMutation.mutate(sp)}
                    className={`min-h-[34px] px-2.5 py-1 rounded-[6px] font-mono text-[13px] cursor-pointer transition-colors ${
                      activeSession.speed_multiplier === sp
                        ? "bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] font-semibold"
                        : "border border-[var(--border-primary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {sp}x
                  </button>
                ))}
              </div>
              <span className="font-mono text-[13px] tabular-nums text-[var(--text-secondary)]">
                Processed: {activeSession.processed_count.toLocaleString()} · Alerts:{" "}
                {activeSession.alerts_generated.toLocaleString()}
              </span>
            </div>
          )}
        </div>

        {activeSession && (
          <ProgressBar
            value={replayPct}
            label={`Chronological Window Rows ${activeSession.start_row_index.toLocaleString()} → ${activeSession.end_row_index.toLocaleString()} (Cursor: ${activeSession.current_row_index.toLocaleString()})`}
            tone={activeSession.status === "running" ? "accent" : "positive"}
          />
        )}
      </PanelBody>
    </SurfacePanel>
  );
}
