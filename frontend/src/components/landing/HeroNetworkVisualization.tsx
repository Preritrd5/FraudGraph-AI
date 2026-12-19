"use client";

import React, { useState } from "react";
import { Pause, Play } from "lucide-react";
import { useTheme } from "@/components/providers/AppProviders";

interface IllustrativeNode {
  id: string;
  label: string;
  role: string;
  x: number;
  y: number;
  radius: number;
  tone: "primary" | "neutral" | "anomaly" | "warning";
  connections: number;
}

interface IllustrativeEdge {
  from: string;
  to: string;
  flagged?: boolean;
}

const NODES: IllustrativeNode[] = [
  { id: "N1", label: "Originator A", role: "Fan-Out Source", x: 105, y: 120, radius: 13, tone: "warning", connections: 3 },
  { id: "N2", label: "Pass-Through B", role: "Intermediary", x: 215, y: 68, radius: 11, tone: "neutral", connections: 3 },
  { id: "N3", label: "Cluster Hub H1", role: "Selected Bridge Node", x: 268, y: 165, radius: 18, tone: "primary", connections: 6 },
  { id: "N4", label: "Shell Relay C", role: "Velocity Flagged Node", x: 375, y: 88, radius: 14, tone: "anomaly", connections: 4 },
  { id: "N5", label: "Settlement D", role: "Supporting Account", x: 142, y: 245, radius: 10, tone: "neutral", connections: 2 },
  { id: "N6", label: "Counterparty E", role: "Cycle Participant", x: 265, y: 278, radius: 12, tone: "neutral", connections: 3 },
  { id: "N7", label: "Aggregation F", role: "Layering Sink", x: 425, y: 215, radius: 15, tone: "anomaly", connections: 4 },
  { id: "N8", label: "Clearing G", role: "Baseline Account", x: 472, y: 128, radius: 10, tone: "neutral", connections: 2 },
  { id: "N9", label: "External H", role: "Corridor Endpoint", x: 388, y: 315, radius: 11, tone: "warning", connections: 2 },
  { id: "N10", label: "Reserve J", role: "Baseline Account", x: 76, y: 196, radius: 9, tone: "neutral", connections: 2 },
];

const EDGES: IllustrativeEdge[] = [
  { from: "N1", to: "N2" },
  { from: "N1", to: "N3", flagged: true },
  { from: "N10", to: "N1" },
  { from: "N10", to: "N5" },
  { from: "N2", to: "N3" },
  { from: "N2", to: "N4" },
  { from: "N3", to: "N4", flagged: true },
  { from: "N3", to: "N5" },
  { from: "N3", to: "N6" },
  { from: "N3", to: "N7", flagged: true },
  { from: "N4", to: "N7", flagged: true },
  { from: "N4", to: "N8" },
  { from: "N6", to: "N7" },
  { from: "N6", to: "N9" },
  { from: "N7", to: "N9" },
  { from: "N8", to: "N7" },
];

export function HeroNetworkVisualization() {
  const { reducedMotion } = useTheme();
  const [selectedId, setSelectedId] = useState<string>("N3");
  const [paused, setPaused] = useState<boolean>(false);

  const animateFlow = !reducedMotion && !paused;
  const selectedNode = NODES.find((n) => n.id === selectedId) ?? NODES[2];

  const nodeColor = (tone: IllustrativeNode["tone"], isSelected: boolean) => {
    if (isSelected) return "var(--accent-primary)";
    if (tone === "anomaly") return "var(--status-danger)";
    if (tone === "warning") return "var(--status-warning)";
    if (tone === "primary") return "var(--accent-primary)";
    return "var(--text-secondary)";
  };

  return (
    <div className="rounded-[16px] border border-[var(--border-primary)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3.5">
      {/* Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
            Illustrative Financial Topology
          </p>
          <p className="text-[14px] font-medium text-[var(--text-primary)] mt-0.5">
            Select a node to highlight connected transfers
          </p>
        </div>

        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          disabled={reducedMotion}
          className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] px-3 text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50 cursor-pointer"
          aria-label={paused ? "Resume network flow animation" : "Pause network flow animation"}
        >
          {paused || reducedMotion ? (
            <>
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{reducedMotion ? "Static" : "Resume"}</span>
            </>
          ) : (
            <>
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Pause</span>
            </>
          )}
        </button>
      </div>

      {/* Lightweight Interactive SVG Graph Canvas */}
      <div className="relative overflow-hidden rounded-[12px] border border-[var(--border-canvas)] bg-[var(--bg-app)]">
        <svg
          viewBox="0 0 540 365"
          role="img"
          aria-label="Illustrative financial account network showing clustered normal nodes and flagged transfer chains connecting originators, intermediaries, and sink accounts."
          className="w-full h-auto block select-none"
        >
          <defs>
            <marker
              id="fg-hero-arrow"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5"
              markerHeight="5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 8 5 L 0 9 z" fill="var(--border-interactive)" />
            </marker>
            <marker
              id="fg-hero-arrow-active"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="5.5"
              markerHeight="5.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 8 5 L 0 9 z" fill="var(--accent-primary)" />
            </marker>
          </defs>

          {/* Subtle Cluster Hulls */}
          <ellipse
            cx="155"
            cy="165"
            rx="112"
            ry="120"
            fill="var(--accent-subtle-bg)"
            fillOpacity="0.4"
            stroke="var(--border-subtle)"
            strokeDasharray="4 4"
          />
          <ellipse
            cx="385"
            cy="195"
            rx="125"
            ry="135"
            fill="var(--bg-secondary)"
            fillOpacity="0.55"
            stroke="var(--border-subtle)"
            strokeDasharray="4 4"
          />

          {/* Directed Edges */}
          {EDGES.map((edge) => {
            const src = NODES.find((n) => n.id === edge.from)!;
            const dst = NODES.find((n) => n.id === edge.to)!;
            const touchesSelected =
              edge.from === selectedNode.id || edge.to === selectedNode.id;

            const dx = dst.x - src.x;
            const dy = dst.y - src.y;
            const len = Math.hypot(dx, dy) || 1;
            const padStart = src.radius + 3;
            const padEnd = dst.radius + 7;
            const x1 = src.x + (dx / len) * padStart;
            const y1 = src.y + (dy / len) * padStart;
            const x2 = dst.x - (dx / len) * padEnd;
            const y2 = dst.y - (dy / len) * padEnd;

            return (
              <line
                key={`${edge.from}-${edge.to}`}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={
                  touchesSelected
                    ? "var(--accent-primary)"
                    : edge.flagged
                    ? "var(--status-danger)"
                    : "var(--border-interactive)"
                }
                strokeWidth={touchesSelected ? 2.2 : edge.flagged ? 1.8 : 1.2}
                strokeOpacity={touchesSelected ? 0.95 : edge.flagged ? 0.72 : 0.45}
                strokeDasharray={edge.flagged && animateFlow ? "6 4" : undefined}
                markerEnd={
                  touchesSelected
                    ? "url(#fg-hero-arrow-active)"
                    : "url(#fg-hero-arrow)"
                }
              >
                {edge.flagged && animateFlow && (
                  <animate
                    attributeName="stroke-dashoffset"
                    from="20"
                    to="0"
                    dur="1.8s"
                    repeatCount="indefinite"
                  />
                )}
              </line>
            );
          })}

          {/* Account Nodes */}
          {NODES.map((node) => {
            const isSelected = node.id === selectedNode.id;
            const fill = nodeColor(node.tone, isSelected);
            return (
              <g
                key={node.id}
                role="button"
                tabIndex={0}
                aria-label={`${node.label}, ${node.role}`}
                onClick={() => setSelectedId(node.id)}
                onMouseEnter={() => setSelectedId(node.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedId(node.id);
                  }
                }}
                className="cursor-pointer focus:outline-none"
              >
                {isSelected && (
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={node.radius + 7}
                    fill="none"
                    stroke="var(--accent-primary)"
                    strokeWidth="1.6"
                    strokeOpacity="0.65"
                  />
                )}
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={node.radius}
                  fill={fill}
                  stroke="var(--bg-surface)"
                  strokeWidth="2.5"
                />
                <text
                  x={node.x}
                  y={node.y + node.radius + 15}
                  textAnchor="middle"
                  fill="var(--text-primary)"
                  fontSize="11.5"
                  fontWeight={isSelected ? "600" : "500"}
                  fontFamily="var(--font-body), sans-serif"
                >
                  {node.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Selected Node Context Strip + Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-3.5 py-2.5 text-[13px]">
        <div className="flex items-center gap-2 min-w-0">
          <span
            aria-hidden="true"
            className="h-2.5 w-2.5 rounded-full shrink-0"
            style={{
              backgroundColor: nodeColor(selectedNode.tone, true),
            }}
          />
          <span className="font-semibold text-[var(--text-primary)]">
            {selectedNode.label}
          </span>
          <span className="text-[var(--text-secondary)]">
            · {selectedNode.role} ({selectedNode.connections} illustrative links)
          </span>
        </div>
        <span className="text-[12px] text-[var(--text-muted)]">
          Illustrative preview diagram — sign in for real dataset graphs
        </span>
      </div>
    </div>
  );
}
