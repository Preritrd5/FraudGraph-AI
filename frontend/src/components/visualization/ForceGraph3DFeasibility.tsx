"use client";

import React, { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useTheme } from "@/components/providers/AppProviders";
import { getGraphPalette } from "@/lib/theme/palette";
import type { DevVizEdge, DevVizNode } from "@/features/dev-viz/sampleTopology";
import { GraphLoader } from "@/components/shared/loading";

// Dynamic SSR-disabled import to keep Next.js App Router server safe
const ForceGraph3D = dynamic(() => import("react-force-graph-3d"), {
  ssr: false,
  loading: () => <GraphLoader message="Initializing 3D WebGL test canvas..." heightClass="h-[460px]" />,
});

export interface ForceGraph3DHandle {
  zoomToFit?: (durationMs?: number, padding?: number) => void;
  pauseAnimation?: () => void;
  renderer?: () => { dispose?: () => void } | undefined;
  scene?: () => { clear?: () => void } | undefined;
  cameraPosition?: (
    pos: { x: number; y: number; z: number },
    lookAt?: { x: number; y: number; z: number },
    ms?: number
  ) => void;
}

export function ForceGraph3DFeasibility({
  nodes,
  links,
  selectedNodeId,
  onSelectNode,
  onSelectEdge,
  onWebGLUnavailable,
  graphRef,
}: {
  nodes: DevVizNode[];
  links: DevVizEdge[];
  selectedNodeId: string | null;
  onSelectNode: (node: DevVizNode) => void;
  onSelectEdge: (edge: DevVizEdge) => void;
  onWebGLUnavailable: (reason: string) => void;
  graphRef: React.MutableRefObject<ForceGraph3DHandle | null>;
}) {
  const { theme, reducedMotion } = useTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 760, height: 460 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({
          width: Math.floor(rect.width),
          height: Math.floor(rect.height),
        });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Explicit WebGL context-loss guard + GPU resource cleanup on unmount
  useEffect(() => {
    const el = containerRef.current;
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      onWebGLUnavailable("WebGL context lost during runtime.");
    };
    el?.addEventListener("webglcontextlost", handleContextLost, true);

    const handleRef = graphRef.current;
    return () => {
      el?.removeEventListener("webglcontextlost", handleContextLost, true);
      try {
        handleRef?.pauseAnimation?.();
        handleRef?.scene?.()?.clear?.();
        handleRef?.renderer?.()?.dispose?.();
      } catch {
        // Safe cleanup guard
      }
    };
  }, [graphRef, onWebGLUnavailable]);

  const gp = getGraphPalette(theme);
  const bg = gp.canvasBg;
  const linkColor = gp.edgeNormal;

  return (
    <div
      ref={containerRef}
      data-testid="fg3d-container"
      className="relative h-[460px] w-full overflow-hidden rounded-[12px] border border-[var(--border-canvas)]"
      style={{ backgroundColor: bg }}
    >
      <ForceGraph3D
        ref={graphRef as React.RefObject<never>}
        width={size.width}
        height={size.height}
        backgroundColor={bg}
        graphData={{ nodes: nodes.map((n) => ({ ...n })), links: links.map((l) => ({ ...l })) }}
        nodeId="id"
        nodeLabel={(n) => {
          const node = n as DevVizNode;
          return `${node.id} | Degree: ${node.degree} | Structural Sample`;
        }}
        nodeVal={(n) => Math.max(2, Math.min(10, (n as DevVizNode).degree * 2.5))}
        nodeColor={(n) => {
          const node = n as DevVizNode;
          if (node.id === selectedNodeId) {
            return gp.nodeSelected;
          }
          if (node.degree >= 2) {
            return gp.nodeHigh;
          }
          return gp.nodeLow;
        }}
        linkColor={() => linkColor}
        linkDirectionalArrowLength={4}
        linkDirectionalArrowRelPos={1}
        linkDirectionalParticles={reducedMotion ? 0 : 1}
        linkDirectionalParticleWidth={1.6}
        cooldownTicks={reducedMotion ? 30 : 80}
        onNodeClick={(n) => {
          const node = n as DevVizNode;
          onSelectNode(node);
        }}
        onLinkClick={(l) => {
          const raw = l as unknown as {
            id: string;
            source: string | { id: string };
            target: string | { id: string };
            amount: number;
            currency: string;
            format: string;
            timestamp: string;
          };
          onSelectEdge({
            id: raw.id,
            source: typeof raw.source === "string" ? raw.source : raw.source.id,
            target: typeof raw.target === "string" ? raw.target : raw.target.id,
            amount: raw.amount,
            currency: raw.currency,
            format: raw.format,
            timestamp: raw.timestamp,
          });
        }}
      />
    </div>
  );
}
