"use client";

import React, { useEffect, useRef } from "react";
import cytoscape, { Core } from "cytoscape";
import { useTheme } from "@/components/providers/AppProviders";
import { getGraphPalette } from "@/lib/theme/palette";
import type { DevVizEdge, DevVizNode } from "@/features/dev-viz/sampleTopology";

export function Cytoscape2DFallback({
  nodes,
  links,
  selectedNodeId,
  onSelectNode,
  onSelectEdge,
  cyRef,
}: {
  nodes: DevVizNode[];
  links: DevVizEdge[];
  selectedNodeId: string | null;
  onSelectNode: (node: DevVizNode) => void;
  onSelectEdge: (edge: DevVizEdge) => void;
  cyRef: React.MutableRefObject<Core | null>;
}) {
  const { theme } = useTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const gp = getGraphPalette(theme);
    const cy = cytoscape({
      container: el,
      elements: [
        ...nodes.map((n) => ({
          data: { ...n, label: n.account },
        })),
        ...links.map((l) => ({
          data: { ...l },
        })),
      ],
      layout: {
        name: "cose",
        animate: false,
        padding: 24,
      },
      style: [
        {
          selector: "node",
          style: {
            "background-color": gp.nodeLow,
            "border-width": 1.5,
            "border-color": gp.borderNormal,
            label: "data(label)",
            "font-size": "9px",
            color: gp.labelText,
            "text-valign": "bottom",
            "text-margin-y": 4,
            width: 22,
            height: 22,
          },
        },
        {
          selector: "node[degree >= 2]",
          style: {
            "background-color": gp.nodeHigh,
            shape: "diamond",
            width: 28,
            height: 28,
          },
        },
        {
          selector: "node:selected",
          style: {
            "border-width": 3,
            "border-color": gp.borderSelected,
          },
        },
        {
          selector: "edge",
          style: {
            width: 1.5,
            "line-color": gp.edgeNormal,
            "target-arrow-color": gp.nodeSeed,
            "target-arrow-shape": "triangle",
            "curve-style": "bezier",
          },
        },
      ],
    });

    cy.on("tap", "node", (evt) => {
      const data = evt.target.data() as DevVizNode;
      onSelectNode(data);
    });

    cy.on("tap", "edge", (evt) => {
      const data = evt.target.data() as DevVizEdge;
      onSelectEdge(data);
    });

    cyRef.current = cy;

    return () => {
      cy.destroy();
      cyRef.current = null;
    };
  }, [nodes, links, theme, cyRef, onSelectNode, onSelectEdge]);

  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.nodes().unselect();
    if (selectedNodeId) {
      cy.getElementById(selectedNodeId).select();
    }
  }, [selectedNodeId, cyRef]);

  return (
    <div
      ref={containerRef}
      data-testid="cy2d-container"
      className="h-[460px] w-full rounded-[12px] border border-[var(--border-canvas)] bg-[var(--graph-canvas)]"
    />
  );
}
