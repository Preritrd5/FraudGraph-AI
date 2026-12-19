"use client";

import React, { useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useTheme } from "@/components/providers/AppProviders";
import { GraphLoader } from "@/components/shared/loading";
import { getGraphPalette, type GraphPalette } from "@/lib/theme/palette";
import type { CanonicalGraphEdge, CanonicalGraphNode } from "@/types/platform";

const ForceGraph3D = dynamic(() => import("react-force-graph-3d"), {
  ssr: false,
  loading: () => <GraphLoader message="Initializing 3D WebGL renderer..." heightClass="h-[580px]" />,
});

export interface Graph3DHandle {
  zoomToFit: (durationMs?: number, padding?: number) => void;
  resetCamera: () => void;
  focusNode: (nodeId: string) => void;
}

interface ForceNode extends CanonicalGraphNode {
  x?: number;
  y?: number;
  z?: number;
}

interface ForceLink extends Omit<CanonicalGraphEdge, "source" | "target"> {
  source: string | ForceNode;
  target: string | ForceNode;
}

function nodeRiskHex(node: CanonicalGraphNode, gp: GraphPalette): string {
  if (node.is_seed) return gp.nodeSeed;
  if (node.risk_tier === "Critical") return gp.nodeCritical;
  if (node.risk_tier === "High") return gp.nodeHigh;
  if (node.risk_tier === "Medium") return gp.nodeMedium;
  return gp.nodeLow;
}

export const Graph3DRenderer = React.forwardRef<
  Graph3DHandle,
  {
    nodes: CanonicalGraphNode[];
    edges: CanonicalGraphEdge[];
    nodeSizeMetric: "risk" | "volume" | "degree";
    selectedNodeId: string | null;
    selectedEdgeId: string | null;
    highlightedClusterId: string | null;
    replayActive: boolean;
    onSelectNode: (node: CanonicalGraphNode) => void;
    onSelectEdge: (edge: CanonicalGraphEdge) => void;
    onWebGLUnavailable: (reason: string) => void;
    heightPx?: number;
  }
>(function Graph3DRenderer(
  {
    nodes,
    edges,
    nodeSizeMetric,
    selectedNodeId,
    selectedEdgeId,
    highlightedClusterId,
    replayActive,
    onSelectNode,
    onSelectEdge,
    onWebGLUnavailable,
    heightPx = 580,
  },
  ref
) {
  const { theme, reducedMotion } = useTheme();
  const gp = getGraphPalette(theme);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fgRef = useRef<{
    zoomToFit?: (ms?: number, pad?: number) => void;
    pauseAnimation?: () => void;
    scene?: () => { clear?: () => void } | undefined;
    renderer?: () => { dispose?: () => void } | undefined;
    cameraPosition?: (
      pos: { x: number; y: number; z: number },
      lookAt?: { x: number; y: number; z: number },
      ms?: number
    ) => void;
  } | null>(null);
  const [width, setWidth] = useState(860);

  const graphData = useMemo(
    () => ({
      nodes: nodes.map((n) => ({ ...n })),
      links: edges.map((e) => ({ ...e })),
    }),
    [nodes, edges]
  );

  useImperativeHandle(ref, () => ({
    zoomToFit: (durationMs = 450, padding = 48) => {
      fgRef.current?.zoomToFit?.(reducedMotion ? 0 : durationMs, padding);
    },
    resetCamera: () => {
      fgRef.current?.cameraPosition?.(
        { x: 0, y: 0, z: 320 },
        { x: 0, y: 0, z: 0 },
        reducedMotion ? 0 : 450
      );
    },
    focusNode: (nodeId: string) => {
      const target = graphData.nodes.find((n) => n.id === nodeId) as ForceNode | undefined;
      if (!target || target.x === undefined || target.y === undefined || target.z === undefined) {
        fgRef.current?.zoomToFit?.(reducedMotion ? 0 : 400, 48);
        return;
      }
      const dist = 85;
      const ratio = 1 + dist / Math.max(1, Math.hypot(target.x, target.y, target.z));
      fgRef.current?.cameraPosition?.(
        { x: target.x * ratio, y: target.y * ratio, z: target.z * ratio },
        { x: target.x, y: target.y, z: target.z },
        reducedMotion ? 0 : 500
      );
    },
  }));

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0) setWidth(Math.floor(rect.width));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Context loss detection & strict WebGL GPU cleanup on unmount
  useEffect(() => {
    const el = containerRef.current;
    const onLost = (e: Event) => {
      e.preventDefault();
      onWebGLUnavailable("WebGL context lost; falling back to 2D Cytoscape.");
    };
    el?.addEventListener("webglcontextlost", onLost, true);
    return () => {
      el?.removeEventListener("webglcontextlost", onLost, true);
      // Read latest ref at unmount because dynamic ForceGraph3D mounts asynchronously after initial setup.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      const current = fgRef.current;
      try {
        current?.pauseAnimation?.();
        current?.scene?.()?.clear?.();
        current?.renderer?.()?.dispose?.();
      } catch {
        // Safe cleanup
      }
    };
  }, [onWebGLUnavailable]);

  const bgColor = gp.canvasBg;

  return (
    <div
      ref={containerRef}
      data-testid="graph-3d-canvas"
      className="relative w-full overflow-hidden rounded-[12px] border border-[var(--border-canvas)]"
      style={{ backgroundColor: bgColor, height: `${heightPx}px` }}
      aria-label="Interactive 3D WebGL financial transaction network canvas"
    >
      <ForceGraph3D
        ref={fgRef as React.RefObject<never>}
        width={width}
        height={heightPx}
        graphData={graphData}
        backgroundColor={bgColor}
        nodeId="id"
        nodeLabel={(obj) => {
          const n = obj as ForceNode;
          return `${n.id} | Risk ${n.risk_score.toFixed(1)} (${n.risk_tier}) | Vol $${n.total_volume_usd.toLocaleString()}`;
        }}
        nodeVal={(obj) => {
          const n = obj as ForceNode;
          if (nodeSizeMetric === "risk") return Math.max(1.5, Math.min(8, 1.5 + n.risk_score * 0.06));
          if (nodeSizeMetric === "volume") {
            return Math.max(1.5, Math.min(8, 1.5 + Math.log10(Math.max(10, n.total_volume_usd)) * 0.8));
          }
          return Math.max(1.5, Math.min(8, 1.5 + (n.in_degree + n.out_degree) * 0.35));
        }}
        nodeColor={(obj) => {
          const n = obj as ForceNode;
          if (n.id === selectedNodeId) return gp.nodeSelected;
          if (highlightedClusterId !== null && n.cluster_id !== highlightedClusterId) {
            return gp.nodeDimmed;
          }
          return nodeRiskHex(n, gp);
        }}
        nodeOpacity={0.94}
        nodeResolution={12}
        linkSource="source"
        linkTarget="target"
        linkLabel={(obj) => {
          const e = obj as ForceLink;
          return `${e.tx_count} tx | $${e.total_amount_usd.toLocaleString()} USD | Max Risk ${e.risk_score.toFixed(1)}`;
        }}
        linkColor={(obj) => {
          const e = obj as ForceLink;
          if (e.id === selectedEdgeId) return gp.edgeSelected;
          if (e.flagged_tx_count > 0 || e.risk_score >= 70) {
            return gp.edgeFlagged;
          }
          return gp.edgeNormal;
        }}
        linkWidth={(obj) => {
          const e = obj as ForceLink;
          return e.id === selectedEdgeId ? 2.4 : Math.max(0.6, Math.min(2.2, 0.5 + Math.log1p(e.tx_count) * 0.4));
        }}
        linkDirectionalArrowLength={3.6}
        linkDirectionalArrowRelPos={1}
        linkDirectionalParticles={(obj) => {
          const e = obj as ForceLink;
          if (!replayActive || reducedMotion) return 0;
          return e.flagged_tx_count > 0 || e.risk_score >= 70 ? 2 : 0;
        }}
        linkDirectionalParticleWidth={1.8}
        linkDirectionalParticleSpeed={0.008}
        cooldownTicks={80}
        onNodeClick={(obj) => onSelectNode(obj as CanonicalGraphNode)}
        onLinkClick={(obj) => {
          const e = obj as ForceLink;
          onSelectEdge({
            ...e,
            source: typeof e.source === "string" ? e.source : e.source.id,
            target: typeof e.target === "string" ? e.target : e.target.id,
          });
        }}
      />
    </div>
  );
});
