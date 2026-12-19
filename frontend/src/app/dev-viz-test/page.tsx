"use client";

import React, { useCallback, useRef, useState, useSyncExternalStore } from "react";
import { Core } from "cytoscape";
import {
  AlertTriangle,
  Box,
  Focus,
  Network,
  RotateCcw,
  ZoomIn,
} from "lucide-react";
import { CommandCenterShell } from "@/components/layout/CommandCenterShell";
import {
  ForceGraph3DFeasibility,
  ForceGraph3DHandle,
} from "@/components/visualization/ForceGraph3DFeasibility";
import { Cytoscape2DFallback } from "@/components/visualization/Cytoscape2DFallback";
import {
  DEV_VIZ_FIXTURE,
  DevVizEdge,
  DevVizNode,
} from "@/features/dev-viz/sampleTopology";
import { detectWebGLSupport, WebGLSupportInfo } from "@/lib/webgl/detect";
import {
  PanelBody,
  PanelHeader,
  PanelTitle,
  SurfacePanel,
} from "@/components/ui/SurfacePanel";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { SelectField } from "@/components/ui/RadixControls";

const SERVER_WEBGL_SNAPSHOT: WebGLSupportInfo = {
  supported: true,
  renderer: null,
  reason: null,
};

let cachedClientWebGL: WebGLSupportInfo | null = null;
function getClientWebGLSnapshot(): WebGLSupportInfo {
  if (cachedClientWebGL === null) {
    cachedClientWebGL = detectWebGLSupport();
  }
  return cachedClientWebGL;
}

export default function DevVizFeasibilityPage() {
  const [mode, setMode] = useState<"3d" | "2d">("3d");
  const detectedWebgl = useSyncExternalStore(
    () => () => {},
    getClientWebGLSnapshot,
    () => SERVER_WEBGL_SNAPSHOT
  );
  const [runtimeFailure, setRuntimeFailure] = useState<string | null>(null);
  const webglInfo: WebGLSupportInfo = runtimeFailure
    ? { supported: false, renderer: null, reason: runtimeFailure }
    : detectedWebgl;
  const [simulateWebGLFailure, setSimulateWebGLFailure] = useState(false);
  const [selectedNode, setSelectedNode] = useState<DevVizNode | null>(
    DEV_VIZ_FIXTURE.nodes[0] ?? null
  );
  const [selectedEdge, setSelectedEdge] = useState<DevVizEdge | null>(null);
  const fgRef = useRef<ForceGraph3DHandle | null>(null);
  const cyRef = useRef<Core | null>(null);

  const effectiveMode: "3d" | "2d" =
    !webglInfo.supported || simulateWebGLFailure ? "2d" : mode;

  const handleWebGLUnavailable = useCallback((reason: string) => {
    setRuntimeFailure(reason);
    setMode("2d");
  }, []);

  const handleFitView = () => {
    if (effectiveMode === "3d") {
      fgRef.current?.zoomToFit?.(350, 32);
    } else {
      cyRef.current?.fit(undefined, 28);
    }
  };

  const handleResetCamera = () => {
    if (effectiveMode === "3d") {
      fgRef.current?.cameraPosition?.({ x: 0, y: 0, z: 260 }, { x: 0, y: 0, z: 0 }, 400);
    } else {
      cyRef.current?.reset();
      cyRef.current?.fit(undefined, 28);
    }
  };

  const handleSelectNodeById = (nodeId: string) => {
    const found = DEV_VIZ_FIXTURE.nodes.find((n) => n.id === nodeId) || null;
    setSelectedNode(found);
    setSelectedEdge(null);
  };

  return (
    <CommandCenterShell
      pageTitle="2D & 3D Graph Rendering Check"
      breadcrumbs={[
        { label: "Workspace", href: "/dashboard" },
        { label: "Rendering Check" },
      ]}
    >
      {/* Explicit Development-Only Fixture Banner */}
      <div
        role="note"
        className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[var(--status-warning)]/40 bg-[var(--status-warning-bg)] px-4 py-3 text-[13px]"
      >
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-warning)]" />
          <div>
            <p className="font-semibold text-[var(--text-primary)]">
              Isolated Development-Only Renderer Verification Fixture
            </p>
            <p className="text-[var(--text-secondary)]">
              Displays {DEV_VIZ_FIXTURE.nodes.length} structural accounts and{" "}
              {DEV_VIZ_FIXTURE.links.length} non-self-loop transfers from{" "}
              <span className="font-mono">HI-Small_Trans_sample.csv</span>.
              Contains zero ML predictions or persistent records.
            </p>
          </div>
        </div>
        <Badge tone="warning">DEV FIXTURE ONLY</Badge>
      </div>

      {/* Controls & Mode Switcher */}
      <SurfacePanel>
        <PanelHeader>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant={effectiveMode === "3d" ? "primary" : "outline"}
              disabled={!webglInfo.supported || simulateWebGLFailure}
              onClick={() => setMode("3d")}
            >
              <Box className="h-3.5 w-3.5" />
              3D WebGL Mode
            </Button>
            <Button
              size="sm"
              variant={effectiveMode === "2d" ? "primary" : "outline"}
              onClick={() => setMode("2d")}
            >
              <Network className="h-3.5 w-3.5" />
              2D Cytoscape Mode
            </Button>
            <Button size="sm" variant="outline" onClick={handleFitView}>
              <ZoomIn className="h-3.5 w-3.5" />
              Fit View
            </Button>
            <Button size="sm" variant="outline" onClick={handleResetCamera}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Camera
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-64">
              <SelectField
                ariaLabel="Jump to account node"
                value={selectedNode?.id ?? ""}
                onValueChange={handleSelectNodeById}
                options={DEV_VIZ_FIXTURE.nodes.map((n) => ({
                  value: n.id,
                  label: `${n.id} (deg ${n.degree})`,
                }))}
              />
            </div>
            <Button
              size="sm"
              variant={simulateWebGLFailure ? "danger" : "secondary"}
              onClick={() => setSimulateWebGLFailure((v) => !v)}
            >
              {simulateWebGLFailure
                ? "Restore WebGL Check"
                : "Test WebGL Fallback"}
            </Button>
          </div>
        </PanelHeader>

        <PanelBody className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 space-y-2">
            {(!webglInfo.supported || simulateWebGLFailure) && (
              <div
                role="status"
                data-testid="webgl-fallback-banner"
                className="rounded-[6px] border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/10 px-3 py-2 text-xs text-[var(--text-primary)]"
              >
                2D Cytoscape.js fallback active:{" "}
                {simulateWebGLFailure
                  ? "Simulated WebGL unavailable check."
                  : webglInfo.reason}
              </div>
            )}

            {effectiveMode === "3d" ? (
              <ForceGraph3DFeasibility
                nodes={DEV_VIZ_FIXTURE.nodes}
                links={DEV_VIZ_FIXTURE.links}
                selectedNodeId={selectedNode?.id ?? null}
                onSelectNode={(n) => {
                  setSelectedNode(n);
                  setSelectedEdge(null);
                }}
                onSelectEdge={(e) => {
                  setSelectedEdge(e);
                  setSelectedNode(null);
                }}
                onWebGLUnavailable={handleWebGLUnavailable}
                graphRef={fgRef}
              />
            ) : (
              <Cytoscape2DFallback
                nodes={DEV_VIZ_FIXTURE.nodes}
                links={DEV_VIZ_FIXTURE.links}
                selectedNodeId={selectedNode?.id ?? null}
                onSelectNode={(n) => {
                  setSelectedNode(n);
                  setSelectedEdge(null);
                }}
                onSelectEdge={(e) => {
                  setSelectedEdge(e);
                  setSelectedNode(null);
                }}
                cyRef={cyRef}
              />
            )}
          </div>

          <div className="lg:col-span-4 space-y-3">
            <SurfacePanel elevated>
              <PanelHeader>
                <PanelTitle className="flex items-center gap-2 text-sm">
                  <Focus className="h-4 w-4 text-[var(--accent-primary)]" />
                  Selected Element Inspector
                </PanelTitle>
                <Badge tone="accent" showIcon={false}>
                  {effectiveMode.toUpperCase()}
                </Badge>
              </PanelHeader>
              <PanelBody className="space-y-3 text-xs">
                <div className="space-y-1">
                  <p className="text-[var(--text-muted)]">WebGL Capability</p>
                  <p className="font-mono text-[var(--text-primary)] break-all">
                    {webglInfo.supported
                      ? webglInfo.renderer || "Supported"
                      : "Unavailable"}
                  </p>
                </div>

                {selectedNode ? (
                  <div
                    data-testid="selected-node-details"
                    className="space-y-2 border-t border-[var(--border-subtle)] pt-3"
                  >
                    <p className="text-[var(--text-muted)]">Selected Account Node</p>
                    <p className="font-mono text-sm font-semibold text-[var(--text-primary)]">
                      {selectedNode.id}
                    </p>
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div>
                        <span className="text-[var(--text-muted)]">Bank Code</span>
                        <p className="font-mono tabular-nums">{selectedNode.bank}</p>
                      </div>
                      <div>
                        <span className="text-[var(--text-muted)]">Sample Degree</span>
                        <p className="font-mono tabular-nums">{selectedNode.degree}</p>
                      </div>
                      <div className="col-span-2">
                        <span className="text-[var(--text-muted)]">
                          Sample Nominal Volume
                        </span>
                        <p className="font-mono tabular-nums">
                          {selectedNode.volume.toLocaleString(undefined, {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : selectedEdge ? (
                  <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
                    <p className="text-[var(--text-muted)]">Selected Transfer Edge</p>
                    <p className="font-mono text-xs font-semibold text-[var(--text-primary)]">
                      {selectedEdge.source} -&gt; {selectedEdge.target}
                    </p>
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div>
                        <span className="text-[var(--text-muted)]">Amount</span>
                        <p className="font-mono tabular-nums">
                          {selectedEdge.amount} {selectedEdge.currency}
                        </p>
                      </div>
                      <div>
                        <span className="text-[var(--text-muted)]">Format</span>
                        <p className="font-mono">{selectedEdge.format}</p>
                      </div>
                      <div className="col-span-2">
                        <span className="text-[var(--text-muted)]">Timestamp</span>
                        <p className="font-mono tabular-nums">{selectedEdge.timestamp}</p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-[var(--text-secondary)]">
                    Click a node or edge, or use the accessible node selector above.
                  </p>
                )}
              </PanelBody>
            </SurfacePanel>
          </div>
        </PanelBody>
      </SurfacePanel>
    </CommandCenterShell>
  );
}
