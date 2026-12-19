"use client";

import React, { useEffect, useImperativeHandle, useMemo, useRef } from "react";
import cytoscape, { Core } from "cytoscape";
import { useTheme } from "@/components/providers/AppProviders";
import { getGraphPalette, type GraphPalette } from "@/lib/theme/palette";
import type { CanonicalGraphEdge, CanonicalGraphNode } from "@/types/platform";

export type Layout2DMode = "cose" | "circle" | "breadthfirst" | "concentric";

export interface Graph2DHandle {
  fit: () => void;
  reset: () => void;
  focusNode: (nodeId: string) => void;
}

function tierColor(tier: string, gp: GraphPalette): string {
  if (tier === "Critical") return gp.nodeCritical;
  if (tier === "High") return gp.nodeHigh;
  if (tier === "Medium") return gp.nodeMedium;
  return gp.nodeLow;
}

function computeNodeSize(
  n: CanonicalGraphNode,
  metric: "risk" | "volume" | "degree"
): number {
  if (metric === "risk") return Math.max(20, Math.min(42, 18 + n.risk_score * 0.24));
  if (metric === "volume") {
    return Math.max(20, Math.min(42, 18 + Math.log10(Math.max(10, n.total_volume_usd)) * 3.1));
  }
  return Math.max(20, Math.min(42, 18 + (n.in_degree + n.out_degree) * 1.4));
}

export const Graph2DRenderer = React.forwardRef<
  Graph2DHandle,
  {
    nodes: CanonicalGraphNode[];
    edges: CanonicalGraphEdge[];
    layoutMode: Layout2DMode;
    nodeSizeMetric: "risk" | "volume" | "degree";
    selectedNodeId: string | null;
    selectedEdgeId: string | null;
    highlightedClusterId: string | null;
    onSelectNode: (node: CanonicalGraphNode) => void;
    onSelectEdge: (edge: CanonicalGraphEdge) => void;
    heightClass?: string;
  }
>(function Graph2DRenderer(
  {
    nodes,
    edges,
    layoutMode,
    nodeSizeMetric,
    selectedNodeId,
    selectedEdgeId,
    highlightedClusterId,
    onSelectNode,
    onSelectEdge,
    heightClass = "h-[580px]",
  },
  ref
) {
  const { theme } = useTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cyRef = useRef<Core | null>(null);
  const gp = useMemo(() => getGraphPalette(theme), [theme]);
  const selectNodeRef = useRef(onSelectNode);
  const selectEdgeRef = useRef(onSelectEdge);
  useEffect(() => {
    selectNodeRef.current = onSelectNode;
    selectEdgeRef.current = onSelectEdge;
  }, [onSelectNode, onSelectEdge]);

  useImperativeHandle(ref, () => ({
    fit: () => {
      cyRef.current?.fit(undefined, 36);
    },
    reset: () => {
      cyRef.current?.fit(undefined, 36);
    },
    focusNode: (nodeId: string) => {
      const cy = cyRef.current;
      if (!cy) return;
      const el = cy.getElementById(nodeId);
      if (el && el.nonempty()) {
        cy.animate({ center: { eles: el }, zoom: 1.35 }, { duration: 280 });
      }
    },
  }));

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const cy = cytoscape({
      container: el,
      elements: [
        ...nodes.map((n) => ({
          data: {
            ...n,
            label: n.account_label,
            fillColor: tierColor(n.risk_tier, gp),
            sizePx: computeNodeSize(n, nodeSizeMetric),
            dimmed:
              highlightedClusterId !== null && n.cluster_id !== highlightedClusterId
                ? 1
                : 0,
            nodeShape:
              n.is_seed
                ? "diamond"
                : n.risk_tier === "Critical" || n.risk_tier === "High"
                ? "hexagon"
                : "ellipse",
          },
        })),
        ...edges.map((e) => ({
          data: {
            ...e,
            strokeColor:
              e.flagged_tx_count > 0 || e.risk_score >= 70
                ? gp.edgeFlagged
                : gp.edgeNormal,
            lineW: Math.max(1.2, Math.min(4.5, 1 + Math.log1p(e.tx_count))),
            dimmed:
              highlightedClusterId !== null &&
              nodes.find((nd) => nd.id === e.source)?.cluster_id !== highlightedClusterId &&
              nodes.find((nd) => nd.id === e.target)?.cluster_id !== highlightedClusterId
                ? 1
                : 0,
          },
        })),
      ],
      layout: {
        name: layoutMode,
        animate: false,
        padding: 32,
      },
      style: [
        {
          selector: "node",
          style: {
            "background-color": "data(fillColor)",
            shape: "data(nodeShape)" as unknown as "ellipse",
            width: "data(sizePx)",
            height: "data(sizePx)",
            "border-width": 1.5,
            "border-color": gp.borderNormal,
            label: "data(label)",
            "font-size": "11px",
            "font-family": "JetBrains Mono, monospace",
            color: gp.labelText,
            "text-valign": "bottom",
            "text-margin-y": 4,
            "text-background-color": gp.labelBg,
            "text-background-opacity": 0.8,
            "text-background-padding": "2px",
          },
        },
        {
          selector: "node[dimmed = 1]",
          style: { opacity: 0.2 },
        },
        {
          selector: "node:selected",
          style: {
            "border-width": 3.5,
            "border-color": gp.borderSelected,
          },
        },
        {
          selector: "edge",
          style: {
            width: "data(lineW)",
            "line-color": "data(strokeColor)",
            "target-arrow-color": "data(strokeColor)",
            "target-arrow-shape": "triangle",
            "curve-style": "bezier",
            opacity: 0.85,
          },
        },
        {
          selector: "edge[dimmed = 1]",
          style: { opacity: 0.14 },
        },
        {
          selector: "edge:selected",
          style: {
            width: 4,
            "line-color": gp.edgeSelected,
            "target-arrow-color": gp.edgeSelected,
          },
        },
      ],
    });

    cy.on("tap", "node", (evt) => {
      selectNodeRef.current(evt.target.data() as CanonicalGraphNode);
    });
    cy.on("tap", "edge", (evt) => {
      selectEdgeRef.current(evt.target.data() as CanonicalGraphEdge);
    });

    if (selectedNodeId) {
      cy.getElementById(selectedNodeId).select();
    }
    if (selectedEdgeId) {
      cy.getElementById(selectedEdgeId).select();
    }

    cyRef.current = cy;
    return () => {
      cy.destroy();
      cyRef.current = null;
    };
    // Rebuild graph only on topology, layout, node size metric, or palette change;
    // selection & cluster highlighting update in place via cy.batch().
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes, edges, layoutMode, nodeSizeMetric, gp]);

  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.batch(() => {
      const nodeCluster = new Map(nodes.map((n) => [n.id, n.cluster_id]));
      cy.nodes().forEach((ele) => {
        const cid = ele.data("cluster_id") as string | null;
        ele.data(
          "dimmed",
          highlightedClusterId !== null && cid !== highlightedClusterId ? 1 : 0
        );
      });
      cy.edges().forEach((ele) => {
        const src = ele.data("source") as string;
        const dst = ele.data("target") as string;
        const sCluster = nodeCluster.get(src);
        const tCluster = nodeCluster.get(dst);
        ele.data(
          "dimmed",
          highlightedClusterId !== null &&
            sCluster !== highlightedClusterId &&
            tCluster !== highlightedClusterId
            ? 1
            : 0
        );
      });
    });
  }, [highlightedClusterId, nodes]);

  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.batch(() => {
      cy.elements().unselect();
      if (selectedNodeId) {
        cy.getElementById(selectedNodeId).select();
      }
      if (selectedEdgeId) {
        cy.getElementById(selectedEdgeId).select();
      }
    });
  }, [selectedNodeId, selectedEdgeId]);

  return (
    <div
      ref={containerRef}
      data-testid="graph-2d-canvas"
      className={`w-full ${heightClass} rounded-[12px] border border-[var(--border-canvas)]`}
      style={{ backgroundColor: gp.canvasBg }}
      aria-label="Interactive 2D financial transaction network canvas"
    />
  );
});
