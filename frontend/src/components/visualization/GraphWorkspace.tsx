"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Box,
  Briefcase,
  Camera,
  Expand,
  Filter,
  Focus,
  Maximize2,
  Minimize2,
  Network,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Share2,
  Table2,
} from "lucide-react";
import { useTheme } from "@/components/providers/AppProviders";
import { useAssistant, useAssistantPageContext } from "@/components/ai/AssistantProvider";
import { PanelBody, PanelHeader, PanelTitle, SurfacePanel } from "@/components/ui/SurfacePanel";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input, SearchInput } from "@/components/ui/Input";
import { RiskIndicator } from "@/components/ui/RiskIndicator";
import {
  EmptyState,
  ErrorState,
  ProgressBar,
  useToast,
} from "@/components/ui/FeedbackStates";
import { GraphLoader } from "@/components/shared/loading";
import {
  Graph2DRenderer,
  type Graph2DHandle,
  type Layout2DMode,
} from "@/components/visualization/Graph2DRenderer";
import { Graph3DRenderer, type Graph3DHandle } from "@/components/visualization/Graph3DRenderer";
import { usePlatformRealtime } from "@/hooks/usePlatformRealtime";
import { backendApi } from "@/lib/api/client";
import { platformApi } from "@/lib/api/platform";
import { detectWebGLSupport } from "@/lib/webgl/detect";
import type { CanonicalGraphDTO, CanonicalGraphEdge, CanonicalGraphNode } from "@/types/platform";

const DEFAULT_WEBGL_SNAPSHOT: { supported: boolean; reason?: string | null } = { supported: true };
const subscribeWebglNoop = () => () => {};

export function GraphWorkspace() {
  const searchParams = useSearchParams();
  const { user } = useTheme();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  const preferencesQuery = useQuery({
    queryKey: ["preferences", user?.id],
    queryFn: () => backendApi.getPreferences(),
    enabled: Boolean(user),
    staleTime: 60_000,
  });
  const preferences = preferencesQuery.data;

  const realtime = usePlatformRealtime(Boolean(user), user?.id ?? null);

  const getClientWebglSnapshot = useCallback(() => {
    if (typeof window === "undefined") return DEFAULT_WEBGL_SNAPSHOT;
    const key = "__fg_webgl_check__";
    const win = window as unknown as Record<string, { supported: boolean; reason?: string | null }>;
    if (!win[key]) {
      win[key] = detectWebGLSupport();
    }
    return win[key];
  }, []);
  const getServerWebglSnapshot = useCallback(() => DEFAULT_WEBGL_SNAPSHOT, []);
  const webglSupport = useSyncExternalStore(
    subscribeWebglNoop,
    getClientWebglSnapshot,
    getServerWebglSnapshot
  );

  // Shared 2D / 3D / Accessible-Table view state
  const [viewModeOverride, setViewMode] = useState<"3d" | "2d" | "table" | null>(null);
  const [runtimeWebglError, setWebglError] = useState<string | null>(null);
  const webglError =
    runtimeWebglError ?? (!webglSupport.supported ? (webglSupport.reason ?? "WebGL unavailable") : null);
  const viewMode: "3d" | "2d" | "table" =
    webglError && (viewModeOverride === null || viewModeOverride === "3d")
      ? "2d"
      : viewModeOverride ?? (preferences?.default_graph_mode === "2d" ? "2d" : "3d");
  const [layout2D, setLayout2D] = useState<Layout2DMode>("cose");
  const [nodeSizeMetric, setNodeSizeMetric] = useState<"risk" | "volume" | "degree">("risk");
  const [filterOpen, setFilterOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Shared Graph Query & Selection State (preserved identically across 2D <-> 3D)
  const linkedCaseId = searchParams.get("case");
  const urlSeedParam = searchParams.get("seed") ?? "";
  const urlClusterParam = searchParams.get("cluster");
  const [seedAccountId, setSeedAccountId] = useState<string>(urlSeedParam);
  const [accountSearch, setAccountSearch] = useState("");
  const [hops, setHops] = useState<number>(2);
  const [maxNodesOverride, setMaxNodes] = useState<number | null>(null);
  const maxNodes =
    maxNodesOverride ??
    Math.min(300, Math.max(50, preferences?.graph_node_cap ?? 150));
  const [minRiskScore, setMinRiskScore] = useState<number>(0);
  const [minAmountUsd, setMinAmountUsd] = useState<number>(0);
  const [highlightedClusterId, setHighlightedClusterId] = useState<string | null>(
    urlClusterParam
  );
  const [timelineHoursBack, setTimelineHoursBack] = useState<number>(0); // 0 = full window

  const [selectedNode, setSelectedNode] = useState<CanonicalGraphNode | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<CanonicalGraphEdge | null>(null);
  const [expandedData, setExpandedData] = useState<{
    nodes: CanonicalGraphNode[];
    edges: CanonicalGraphEdge[];
  }>({ nodes: [], edges: [] });
  const [tracedPaths, setTracedPaths] = useState<
    Array<{ hop_count: number; accounts: string[]; edges: unknown[] }>
  >([]);

  const [prevUrlSeed, setPrevUrlSeed] = useState(urlSeedParam);
  const [prevUrlCluster, setPrevUrlCluster] = useState(urlClusterParam);
  if (prevUrlSeed !== urlSeedParam) {
    setPrevUrlSeed(urlSeedParam);
    setSeedAccountId(urlSeedParam);
    setExpandedData({ nodes: [], edges: [] });
    setTracedPaths([]);
    setSelectedNode(null);
    setSelectedEdge(null);
  }
  if (prevUrlCluster !== urlClusterParam) {
    setPrevUrlCluster(urlClusterParam);
    setHighlightedClusterId(urlClusterParam);
  }

  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const g2dRef = useRef<Graph2DHandle | null>(null);
  const g3dRef = useRef<Graph3DHandle | null>(null);
  const { setFullscreenBlocked } = useAssistant();

  useEffect(() => {
    setFullscreenBlocked(isFullscreen);
    return () => setFullscreenBlocked(false);
  }, [isFullscreen, setFullscreenBlocked]);

  useAssistantPageContext({
    context_type: "graph",
    context_id: selectedNode?.id || seedAccountId || null,
    label: selectedNode?.id
      ? `Graph Node ${selectedNode.id}`
      : seedAccountId
      ? `Graph Seed ${seedAccountId.slice(0, 12)}`
      : "Graph Intelligence",
    route: "/graph",
  });

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const summaryQuery = useQuery({
    queryKey: ["analytics", "summary", user?.id],
    queryFn: () => platformApi.getAnalyticsSummary(),
    enabled: Boolean(user),
  });

  const endTsParam = useMemo(() => {
    const maxIso = summaryQuery.data?.dataset?.max_timestamp;
    if (!maxIso || timelineHoursBack <= 0) return undefined;
    const ms = new Date(maxIso).getTime() - timelineHoursBack * 3600 * 1000;
    return new Date(ms).toISOString();
  }, [summaryQuery.data?.dataset?.max_timestamp, timelineHoursBack]);

  const graphQuery = useQuery({
    queryKey: [
      "graph",
      "explore",
      seedAccountId,
      hops,
      maxNodes,
      minRiskScore,
      minAmountUsd,
      endTsParam,
    ],
    queryFn: () =>
      platformApi.exploreGraph({
        seed_account_id: seedAccountId || undefined,
        hops,
        max_nodes: maxNodes,
        max_edges: Math.min(1200, maxNodes * 5),
        min_risk_score: minRiskScore,
        min_amount_usd: minAmountUsd,
        end_ts: endTsParam,
      }),
    enabled: Boolean(user),
    placeholderData: keepPreviousData,
  });

  const accountSearchQuery = useQuery({
    queryKey: ["accounts", "graph-search", accountSearch],
    queryFn: () => platformApi.listAccounts({ search: accountSearch.trim(), page: 1, page_size: 8 }),
    enabled: Boolean(user && accountSearch.trim().length >= 2),
  });

  const replaySessionsQuery = useQuery({
    queryKey: ["replay", "sessions", user?.id],
    queryFn: () => platformApi.listReplaySessions(),
    enabled: Boolean(user),
    refetchInterval: (q) => (q.state.data?.[0]?.status === "running" ? 2000 : false),
  });
  const activeReplay = replaySessionsQuery.data?.[0];

  const mergedGraph = useMemo(() => {
    const base: CanonicalGraphDTO | undefined = graphQuery.data;
    if (!base) return { nodes: [], edges: [], clusters: [], meta: undefined };

    const nodeMap = new Map<string, CanonicalGraphNode>();
    for (const n of base.nodes) nodeMap.set(n.id, n);
    for (const n of expandedData.nodes) {
      if (!nodeMap.has(n.id)) nodeMap.set(n.id, n);
    }

    const edgeMap = new Map<string, CanonicalGraphEdge>();
    for (const e of base.edges) {
      if (nodeMap.has(e.source) && nodeMap.has(e.target)) edgeMap.set(e.id, e);
    }
    for (const e of expandedData.edges) {
      if (!edgeMap.has(e.id) && nodeMap.has(e.source) && nodeMap.has(e.target)) {
        edgeMap.set(e.id, e);
      }
    }

    return {
      nodes: Array.from(nodeMap.values()),
      edges: Array.from(edgeMap.values()),
      clusters: base.clusters,
      meta: base.meta,
    };
  }, [graphQuery.data, expandedData]);

  const handleWebGLUnavailable = useCallback((reason: string) => {
    setWebglError(reason);
    setViewMode("2d");
  }, []);

  const expandMutation = useMutation({
    mutationFn: (nodeDbId: string) => platformApi.getAccountNeighbors(nodeDbId, 1, 60),
    onSuccess: (sub) => {
      setExpandedData((prev) => ({
        nodes: [...prev.nodes, ...sub.nodes],
        edges: [...prev.edges, ...sub.edges],
      }));
      pushToast({
        title: "Neighbourhood expanded",
        description: `Merged ${sub.nodes.length} nodes & ${sub.edges.length} directed links.`,
        tone: "positive",
      });
    },
  });

  const traceMutation = useMutation({
    mutationFn: (nodeDbId: string) => platformApi.traceGraphPaths(nodeDbId, 3),
    onSuccess: (res) => {
      setTracedPaths(res.paths);
      if (res.paths.length === 0) {
        pushToast({
          title: "No temporal multi-hop chains",
          description: "No causal 2-3 hop sequences found from this account.",
          tone: "warning",
        });
      }
    },
  });

  const attachSnapshotMutation = useMutation({
    mutationFn: ({ stamp }: { stamp: string }) => {
      if (!linkedCaseId) throw new Error("No linked case selected.");
      const g = mergedGraph;
      const isTrunc = Boolean(g.meta?.truncated_by_budget);
      return platformApi.addCaseEvidence(linkedCaseId, {
        evidence_type: "graph_snapshot",
        reference_id: `${viewMode}-${seedAccountId || "hubs"}-${g.nodes.length}n-${stamp}`,
        caption: `Graph Snapshot (${viewMode.toUpperCase()}, ${g.nodes.length} nodes / ${g.edges.length} edges${isTrunc ? ", TRUNCATED" : ""})`,
        dataset_version: g.meta?.dataset_id,
        historical_context: {
          view_mode: viewMode,
          seed_account_id: seedAccountId || null,
          hops,
          max_nodes: maxNodes,
          min_risk_score: minRiskScore,
          min_amount_usd: minAmountUsd,
          end_ts: endTsParam ?? null,
          highlighted_cluster_id: highlightedClusterId,
          truncated: isTrunc,
        },
        snapshot_payload: {
          node_ids: g.nodes.slice(0, 60).map((n) => n.id),
          edge_ids: g.edges.slice(0, 80).map((e) => e.id),
          clusters: g.clusters,
        },
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["cases"] });
      pushToast({
        title: "Graph snapshot attached to case",
        description: "Preserved filter parameters, visible nodes/edges & truncation status.",
        tone: "positive",
      });
    },
    onError: (err) =>
      pushToast({
        title: "Snapshot attachment failed",
        description: err instanceof Error ? err.message : "Error",
        tone: "danger",
      }),
  });

  const replayControlMutation = useMutation({
    mutationFn: async (action: "start" | "pause" | "resume") => {
      if (!activeReplay) throw new Error("Create a replay session on Transaction Monitor first.");
      if (action === "start") return platformApi.startReplay(activeReplay.id);
      if (action === "pause") return platformApi.pauseReplay(activeReplay.id);
      return platformApi.resumeReplay(activeReplay.id);
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["replay"] }),
    onError: (err) =>
      pushToast({
        title: "Replay error",
        description: err instanceof Error ? err.message : "Failed",
        tone: "danger",
      }),
  });

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && workspaceRef.current) {
        await workspaceRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      setIsFullscreen((v) => !v);
    }
  };

  const resetAllFilters = () => {
    setSeedAccountId("");
    setHops(2);
    setMaxNodes(150);
    setMinRiskScore(0);
    setMinAmountUsd(0);
    setHighlightedClusterId(null);
    setTimelineHoursBack(0);
    setExpandedData({ nodes: [], edges: [] });
    setSelectedNode(null);
    setSelectedEdge(null);
    setTracedPaths([]);
  };

  // Resolve DB UUID directly from node DTO (or seed fallback)
  const selectedNodeDbId = selectedNode?.db_id ?? (selectedNode?.is_seed ? seedAccountId || null : null);

  return (
    <div
      ref={workspaceRef}
      className={`space-y-3 ${isFullscreen ? "bg-[var(--bg-app)] p-4 overflow-y-auto" : ""}`}
    >
      {/* Top Investigation Toolbar */}
      <SurfacePanel>
        <PanelBody className="flex flex-wrap items-center justify-between gap-2.5 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {/* Search & Seed Focus */}
            <div className="relative">
              <SearchInput
                value={accountSearch}
                onChange={(e) => setAccountSearch(e.target.value)}
                placeholder="Search accounts..."
                className="w-60 h-10"
              />
              {accountSearch.trim().length >= 2 && (accountSearchQuery.data?.items.length ?? 0) > 0 && (
                <div className="absolute left-0 top-11 z-40 w-72 rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-surface)] shadow-[var(--shadow-elevated)] p-1.5">
                  {accountSearchQuery.data?.items.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => {
                        setSeedAccountId(a.id);
                        setAccountSearch("");
                        setExpandedData({ nodes: [], edges: [] });
                      }}
                      className="w-full flex items-center justify-between rounded-[6px] px-2.5 py-2 text-left text-[13px] hover:bg-[var(--nav-hover-bg)] cursor-pointer"
                    >
                      <span className="font-mono truncate">{a.canonical_account_id}</span>
                      <RiskIndicator tier={a.risk_tier} compact />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 3D / 2D / Accessible Table Mode Switcher */}
            <div className="inline-flex h-10 items-center rounded-[10px] border border-[var(--border-interactive)] bg-[var(--bg-secondary)] p-0.5">
              <button
                type="button"
                disabled={Boolean(webglError)}
                onClick={() => setViewMode("3d")}
                className={`inline-flex h-9 items-center gap-1.5 px-3 rounded-[8px] text-[13px] font-medium cursor-pointer disabled:opacity-45 ${
                  viewMode === "3d"
                    ? "bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Box className="h-4 w-4" />
                3D WebGL
              </button>
              <button
                type="button"
                onClick={() => setViewMode("2d")}
                className={`inline-flex h-9 items-center gap-1.5 px-3 rounded-[8px] text-[13px] font-medium cursor-pointer ${
                  viewMode === "2d"
                    ? "bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Network className="h-4 w-4" />
                2D Forensic
              </button>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`inline-flex h-9 items-center gap-1.5 px-3 rounded-[8px] text-[13px] font-medium cursor-pointer ${
                  viewMode === "table"
                    ? "bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Table2 className="h-4 w-4" />
                Table View
              </button>
            </div>

            {viewMode === "2d" && (
              <select
                aria-label="2D graph layout"
                value={layout2D}
                onChange={(e) => setLayout2D(e.target.value as Layout2DMode)}
                className="h-10 rounded-[8px] border border-[var(--border-interactive)] bg-[var(--bg-secondary)] px-3 text-[14px]"
              >
                <option value="cose">Force-Directed</option>
                <option value="concentric">Concentric</option>
                <option value="breadthfirst">Hierarchical</option>
                <option value="circle">Circular</option>
              </select>
            )}

            <select
              aria-label="Node size metric"
              value={nodeSizeMetric}
              onChange={(e) => setNodeSizeMetric(e.target.value as "risk" | "volume" | "degree")}
              className="h-10 rounded-[8px] border border-[var(--border-interactive)] bg-[var(--bg-secondary)] px-3 text-[14px]"
            >
              <option value="risk">Size: Risk Score</option>
              <option value="volume">Size: Volume (USD)</option>
              <option value="degree">Size: Connections</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setFilterOpen((o) => !o)}
              aria-expanded={filterOpen}
            >
              <Filter className="h-3.5 w-3.5" />
              Filters
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (viewMode === "3d") g3dRef.current?.zoomToFit();
                if (viewMode === "2d") g2dRef.current?.fit();
              }}
            >
              <Expand className="h-3.5 w-3.5" />
              Fit
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (viewMode === "3d") g3dRef.current?.resetCamera();
                if (viewMode === "2d") g2dRef.current?.reset();
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset View
            </Button>
            <Button variant="outline" size="sm" onClick={toggleFullscreen}>
              {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              {isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
            </Button>
          </div>
        </PanelBody>
      </SurfacePanel>

      {linkedCaseId && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[var(--accent-primary)]/40 bg-[var(--bg-elevated)] px-3 py-2 text-xs">
          <div className="flex items-center gap-2">
            <Briefcase className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span className="font-medium text-[var(--text-primary)]">
              Investigating Case Context:
            </span>
            <span className="font-mono text-[var(--accent-primary-text)]">{linkedCaseId.slice(0, 8)}</span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="primary"
              loading={attachSnapshotMutation.isPending}
              disabled={mergedGraph.nodes.length === 0}
              onClick={() => attachSnapshotMutation.mutate({ stamp: String(Date.now()) })}
            >
              {!attachSnapshotMutation.isPending && <Camera className="h-3.5 w-3.5" />}
              {attachSnapshotMutation.isPending ? "Attaching Snapshot..." : "Attach Graph Snapshot to Case"}
            </Button>
            <Link
              href={`/investigations?case=${encodeURIComponent(linkedCaseId)}`}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Return to Case
            </Link>
          </div>
        </div>
      )}

      {webglError && (
        <div className="flex items-center justify-between gap-3 rounded-[6px] border border-[var(--status-warning)]/40 bg-[var(--status-warning-bg)] px-3 py-2 text-xs text-[var(--status-warning)]">
          <span>{webglError} — Switched safely to Cytoscape 2D &amp; Accessible Relationship Table.</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const info = detectWebGLSupport();
              if (info.supported) {
                setWebglError(null);
                setViewMode("3d");
              }
            }}
          >
            Retry 3D
          </Button>
        </div>
      )}

      {/* Main Graph Grid: Filter Rail + Canvas + Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        {filterOpen && (
          <SurfacePanel className="xl:col-span-3">
            <PanelHeader>
              <PanelTitle>Network Filters &amp; Timeline</PanelTitle>
              <Button variant="ghost" size="sm" onClick={resetAllFilters}>
                Reset Filters
              </Button>
            </PanelHeader>
            <PanelBody className="space-y-3 text-[13px]">
              <div>
                <label className="block mb-1 text-[var(--text-secondary)]">Hop Depth ({hops})</label>
                <input
                  type="range"
                  min={1}
                  max={3}
                  value={hops}
                  onChange={(e) => setHops(Number(e.target.value))}
                  className="w-full"
                />
              </div>

              <div>
                <label className="block mb-1 text-[var(--text-secondary)]">Node Render Cap ({maxNodes})</label>
                <input
                  type="range"
                  min={30}
                  max={300}
                  step={10}
                  value={maxNodes}
                  onChange={(e) => setMaxNodes(Number(e.target.value))}
                  className="w-full"
                />
              </div>

              <div>
                <label className="block mb-1 text-[var(--text-secondary)]">Min Risk Score</label>
                <select
                  value={minRiskScore}
                  onChange={(e) => setMinRiskScore(Number(e.target.value))}
                  className="h-10 w-full rounded-[8px] border border-[var(--border-interactive)] bg-[var(--bg-elevated)] px-3 text-[14px]"
                >
                  <option value={0}>All (0+)</option>
                  <option value={40}>Watchlist (40+)</option>
                  <option value={70}>High Risk (70+)</option>
                  <option value={85}>Critical (85+)</option>
                </select>
              </div>

              <div>
                <label className="block mb-1 text-[var(--text-secondary)]">Min Edge Volume (USD)</label>
                <Input
                  type="number"
                  min={0}
                  step={500}
                  value={minAmountUsd}
                  onChange={(e) => setMinAmountUsd(Math.max(0, Number(e.target.value) || 0))}
                />
              </div>

              <div>
                <label className="block mb-1 text-[var(--text-secondary)]">
                  Cluster Isolation ({mergedGraph.clusters.length} active)
                </label>
                <select
                  value={highlightedClusterId ?? ""}
                  onChange={(e) => setHighlightedClusterId(e.target.value || null)}
                  className="h-10 w-full rounded-[8px] border border-[var(--border-interactive)] bg-[var(--bg-elevated)] px-3 text-[14px]"
                >
                  <option value="">All Communities Visible</option>
                  {mergedGraph.clusters.map((c) => (
                    <option key={c.cluster_id} value={c.cluster_id}>
                      {c.cluster_id} ({c.node_count} accts | avg risk {c.mean_risk_score})
                    </option>
                  ))}
                </select>
              </div>

              <div className="border-t border-[var(--border-subtle)] pt-3">
                <label className="block mb-1 text-[var(--text-secondary)]">
                  Historical Timeline Cutoff:{" "}
                  <span className="font-mono text-[var(--text-primary)]">
                    {timelineHoursBack === 0 ? "Latest Window" : `-${timelineHoursBack}h`}
                  </span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={72}
                  step={4}
                  value={timelineHoursBack}
                  onChange={(e) => setTimelineHoursBack(Number(e.target.value))}
                  className="w-full"
                />
                <p className="mt-1 text-[12px] text-[var(--text-muted)]">
                  Excludes future edges occurring after the chosen historical cutoff.
                </p>
              </div>

              {/* Visual Legend */}
              <div className="border-t border-[var(--border-subtle)] pt-3 space-y-2">
                <p className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[var(--text-secondary)]">Visual Legend</p>
                <div className="grid grid-cols-2 gap-1.5">
                  <RiskIndicator tier="Critical" compact />
                  <RiskIndicator tier="High" compact />
                  <RiskIndicator tier="Medium" compact />
                  <RiskIndicator tier="Low" compact />
                </div>
                <p className="text-[12px] text-[var(--text-muted)]">
                  Diamonds = seed focus; Hexagons = high/critical risk; Red directed edges = flagged transfer paths.
                </p>
              </div>
            </PanelBody>
          </SurfacePanel>
        )}

        {/* Primary Canvas (6 or 9 cols) */}
        <div className={filterOpen ? "xl:col-span-6 space-y-3" : "xl:col-span-9 space-y-3"}>
          {graphQuery.isLoading && !graphQuery.data ? (
            <GraphLoader message="Building network visualization..." heightClass="h-[580px]" />
          ) : graphQuery.isError && !graphQuery.data ? (
            <ErrorState
              title="Graph exploration failed"
              message={graphQuery.error instanceof Error ? graphQuery.error.message : "Failed"}
              onRetry={() => void graphQuery.refetch()}
            />
          ) : mergedGraph.nodes.length === 0 ? (
            <EmptyState
              icon={Network}
              title="No matching financial network subgraph"
              description="Relax risk/amount filters or clear seed focus to view the active operational network."
            />
          ) : (
            <div className="relative space-y-3">
              {graphQuery.isFetching && (
                <GraphLoader overlay message="Updating network subgraph..." />
              )}
              {viewMode === "3d" && (
                <Graph3DRenderer
                  ref={g3dRef}
                  nodes={mergedGraph.nodes}
                  edges={mergedGraph.edges}
                  nodeSizeMetric={nodeSizeMetric}
                  selectedNodeId={selectedNode?.id ?? null}
                  selectedEdgeId={selectedEdge?.id ?? null}
                  highlightedClusterId={highlightedClusterId}
                  replayActive={activeReplay?.status === "running"}
                  onSelectNode={(n) => {
                    setSelectedNode(n);
                    setSelectedEdge(null);
                  }}
                  onSelectEdge={(e) => {
                    setSelectedEdge(e);
                    setSelectedNode(null);
                  }}
                  onWebGLUnavailable={handleWebGLUnavailable}
                  heightPx={isFullscreen ? 680 : 580}
                />
              )}

              {viewMode === "2d" && (
                <Graph2DRenderer
                  ref={g2dRef}
                  nodes={mergedGraph.nodes}
                  edges={mergedGraph.edges}
                  layoutMode={layout2D}
                  nodeSizeMetric={nodeSizeMetric}
                  selectedNodeId={selectedNode?.id ?? null}
                  selectedEdgeId={selectedEdge?.id ?? null}
                  highlightedClusterId={highlightedClusterId}
                  onSelectNode={(n) => {
                    setSelectedNode(n);
                    setSelectedEdge(null);
                  }}
                  onSelectEdge={(e) => {
                    setSelectedEdge(e);
                    setSelectedNode(null);
                  }}
                  heightClass={isFullscreen ? "h-[680px]" : "h-[580px]"}
                />
              )}

              {viewMode === "table" && (
                <SurfacePanel>
                  <PanelHeader>
                    <PanelTitle>Accessible Relationship Table ({mergedGraph.edges.length} edges)</PanelTitle>
                  </PanelHeader>
                  <PanelBody className="max-h-[540px] overflow-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[var(--border-primary)] text-[11px] uppercase text-[var(--text-muted)]">
                        <tr>
                          <th className="py-2 pr-2">Source</th>
                          <th className="py-2 px-2">Target</th>
                          <th className="py-2 px-2 text-right">Tx Count</th>
                          <th className="py-2 px-2 text-right">Volume (USD)</th>
                          <th className="py-2 pl-2">Risk</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {mergedGraph.edges.map((ed) => (
                          <tr
                            key={ed.id}
                            onClick={() => {
                              setSelectedEdge(ed);
                              setSelectedNode(null);
                            }}
                            className="hover:bg-[var(--bg-elevated)] cursor-pointer"
                          >
                            <td className="py-1.5 pr-2 font-mono">{ed.source}</td>
                            <td className="py-1.5 px-2 font-mono">{ed.target}</td>
                            <td className="py-1.5 px-2 text-right font-mono">{ed.tx_count}</td>
                            <td className="py-1.5 px-2 text-right font-mono">
                              ${ed.total_amount_usd.toLocaleString()}
                            </td>
                            <td className="py-1.5 pl-2">
                              <RiskIndicator tier={ed.risk_tier} score={ed.risk_score} compact />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </PanelBody>
                </SurfacePanel>
              )}

              {/* Graph Telemetry & Playback Status Strip */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-[13px]">
                <div className="flex flex-wrap items-center gap-3 font-mono text-[13px] text-[var(--text-secondary)]">
                  <span>
                    Visible: <strong className="text-[var(--text-primary)]">{mergedGraph.nodes.length}</strong> nodes /{" "}
                    <strong className="text-[var(--text-primary)]">{mergedGraph.edges.length}</strong> edges
                  </span>
                  {mergedGraph.meta?.truncated_by_budget && (
                    <Badge tone="warning">
                      <AlertTriangle className="h-3 w-3 mr-1" />
                      Bounded by cap ({mergedGraph.meta.max_nodes_budget} nodes)
                    </Badge>
                  )}
                  <Badge tone={realtime.status === "subscribed" ? "positive" : "neutral"}>
                    <Radio className="h-3 w-3 mr-1" />
                    {realtime.status}
                  </Badge>
                </div>

                {activeReplay && (
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[13px] text-[var(--text-muted)]">
                      Replay: {activeReplay.status} ({activeReplay.processed_count} tx)
                    </span>
                    {activeReplay.status === "running" ? (
                      <Button variant="outline" size="sm" onClick={() => replayControlMutation.mutate("pause")}>
                        <Pause className="h-3 w-3" /> Pause
                      </Button>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          replayControlMutation.mutate(activeReplay.status === "paused" ? "resume" : "start")
                        }
                      >
                        <Play className="h-3 w-3" /> {activeReplay.status === "paused" ? "Resume" : "Play"}
                      </Button>
                    )}
                  </div>
                )}
              </div>
              {activeReplay && activeReplay.status === "running" && (
                <ProgressBar
                  value={Math.min(
                    100,
                    Math.round(
                      (activeReplay.processed_count /
                        Math.max(1, activeReplay.end_row_index - activeReplay.start_row_index + 1)) *
                        100
                    )
                  )}
                  label="Historical Replay Stream Active"
                  detail={`${activeReplay.processed_count} tx`}
                  tone="accent"
                />
              )}
            </div>
          )}
        </div>

        {/* Right Account & Relationship Inspector (3 cols) */}
        <SurfacePanel className="xl:col-span-3">
          <PanelHeader>
            <PanelTitle>Inspector</PanelTitle>
            {selectedNode && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  if (viewMode === "3d") g3dRef.current?.focusNode(selectedNode.id);
                  if (viewMode === "2d") g2dRef.current?.focusNode(selectedNode.id);
                }}
              >
                <Focus className="h-3.5 w-3.5" /> Camera
              </Button>
            )}
          </PanelHeader>
          <PanelBody className="space-y-3 text-[13px]">
            {!selectedNode && !selectedEdge ? (
              <EmptyState
                icon={Share2}
                title="Select a node or directed edge"
                description="Click any account node or transfer edge to inspect risk telemetry, cluster membership, and multi-hop paths."
              />
            ) : selectedNode ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-[var(--accent-primary-text)] truncate">
                    {selectedNode.id}
                  </span>
                  <RiskIndicator tier={selectedNode.risk_tier} score={selectedNode.risk_score} compact />
                </div>

                <div className="grid grid-cols-2 gap-2 font-mono text-[13px] rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
                  <div>In-Deg: {selectedNode.in_degree}</div>
                  <div>Out-Deg: {selectedNode.out_degree}</div>
                  <div>Vol: ${selectedNode.total_volume_usd.toLocaleString()}</div>
                  <div>Alerts: {selectedNode.alert_count}</div>
                  <div>Cluster: {selectedNode.cluster_id ?? "N/A"}</div>
                  <div>PR: {selectedNode.pagerank.toExponential(2)}</div>
                </div>

                <div className="flex flex-col gap-2">
                  <Link
                    href={`/accounts?search=${encodeURIComponent(selectedNode.id)}`}
                    className={buttonVariants({ variant: "primary", size: "sm", className: "w-full" })}
                  >
                    Open Account Intelligence
                  </Link>
                  {selectedNodeDbId && (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        loading={expandMutation.isPending}
                        onClick={() => expandMutation.mutate(selectedNodeDbId)}
                      >
                        {expandMutation.isPending ? "Expanding..." : "Expand +1 Hop Neighbors"}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        loading={traceMutation.isPending}
                        onClick={() => traceMutation.mutate(selectedNodeDbId)}
                      >
                        {traceMutation.isPending ? "Tracing Paths..." : "Trace Causal Fund Paths"}
                      </Button>
                    </>
                  )}
                </div>

                {tracedPaths.length > 0 && (
                  <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-2">
                    <p className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[var(--text-secondary)]">
                      Temporal Fund Paths ({tracedPaths.length})
                    </p>
                    <div className="space-y-1.5 max-h-44 overflow-y-auto">
                      {tracedPaths.map((p, idx) => (
                        <div key={idx} className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2 font-mono text-[12px]">
                          {p.accounts.join(" → ")} ({p.hop_count} hops)
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              selectedEdge && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[13px] font-semibold text-[var(--text-primary)] truncate">
                      {selectedEdge.source} &rarr; {selectedEdge.target}
                    </span>
                    <RiskIndicator tier={selectedEdge.risk_tier} score={selectedEdge.risk_score} compact />
                  </div>
                  <div className="space-y-1.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 font-mono text-[13px]">
                    <div>Aggregated Transfers: {selectedEdge.tx_count}</div>
                    <div>Flagged Count: {selectedEdge.flagged_tx_count}</div>
                    <div>Sum USD: ${selectedEdge.total_amount_usd.toLocaleString()}</div>
                    <div>Max Single USD: ${selectedEdge.max_amount_usd.toLocaleString()}</div>
                    <div>Primary Channel: {selectedEdge.primary_format}</div>
                    <div>First Tx: {selectedEdge.first_tx_ts.slice(0, 16)}</div>
                    <div>Last Tx: {selectedEdge.last_tx_ts.slice(0, 16)}</div>
                  </div>
                  <p className="text-[12px] text-[var(--text-muted)]">
                    Edge metrics reflect currency-normalized aggregation across the displayed historical window.
                  </p>
                </div>
              )
            )}
          </PanelBody>
        </SurfacePanel>
      </div>
    </div>
  );
}
