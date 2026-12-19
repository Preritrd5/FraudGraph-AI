"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, BrainCircuit, FlaskConical, LayoutDashboard, Network, Sparkles } from "lucide-react";
import { useTheme } from "@/components/providers/AppProviders";
import { buttonVariants } from "@/components/ui/Button";

type ShowcaseTabId = "dashboard" | "ai" | "graph" | "xai" | "ml";

const SHOWCASE_TABS: Array<{
  id: ShowcaseTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  summary: string;
  targetRoute: string;
}> = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    summary:
      "Executive telemetry separating analyzed counts, model configuration, transaction activity trends, risk bands, replay controls and open alerts.",
    targetRoute: "/dashboard",
  },
  {
    id: "ai",
    label: "AI Assistant",
    icon: Sparkles,
    summary:
      "Gemini-powered financial intelligence copilot answering questions from authorized records with verified evidence links and human review guidance.",
    targetRoute: "/ai-assistant",
  },
  {
    id: "graph",
    label: "Graph Intelligence",
    icon: Network,
    summary:
      "Interactive 2D Cytoscape.js and 3D Three.js network views with community clustering, counterparty inspection and chronological timeline filtering.",
    targetRoute: "/graph",
  },
  {
    id: "xai",
    label: "Explainable AI",
    icon: BrainCircuit,
    summary:
      "Three-layer mathematical explanation combining distributional Z-score deviations, local One-Class SVM feature sensitivity, and network context.",
    targetRoute: "/explainability",
  },
  {
    id: "ml",
    label: "ML Laboratory",
    icon: FlaskConical,
    summary:
      "Controlled model experimentation comparing One-Class SVM feature tiers (Tx, Behavioural, Graph) with Isolation Forest and Local Outlier Factor.",
    targetRoute: "/ml-lab",
  },
];

export function ProductShowcase() {
  const { user, authLoading } = useTheme();
  const [activeTab, setActiveTab] = useState<ShowcaseTabId>("dashboard");
  const isAuthenticated = !authLoading && Boolean(user);
  const current = SHOWCASE_TABS.find((t) => t.id === activeTab)!;

  return (
    <section
      aria-labelledby="showcase-heading"
      className="py-16 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-10 xl:px-12 space-y-10">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-[680px] space-y-3">
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-primary-text)]">
              Platform Preview
            </p>
            <h2
              id="showcase-heading"
              className="font-heading text-[30px] sm:text-[38px] lg:text-[42px] font-bold tracking-[-0.025em] leading-[1.15] text-[var(--text-primary)]"
            >
              Explore the intelligence workspace.
            </h2>
            <p className="text-[16px] sm:text-[18px] leading-[1.6] text-[var(--text-secondary)]">
              Preview the structure of each core workspace surface before signing in.
              Displayed previews use illustrative sample layouts—never private
              customer or live investigation data.
            </p>
          </div>

          <Link
            href={isAuthenticated ? current.targetRoute : "/register"}
            className={buttonVariants({ variant: "outline", size: "md", className: "self-start" })}
          >
            <span>{isAuthenticated ? `Open ${current.label}` : "Create Account to Explore"}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {/* Accessible Showcase Tabs */}
        <div className="space-y-6">
          <div
            role="tablist"
            aria-label="Product Showcase Workspaces"
            className="flex flex-wrap gap-2 rounded-[12px] border border-[var(--border-primary)] bg-[var(--bg-surface)] p-1.5"
          >
            {SHOWCASE_TABS.map((tab) => {
              const Icon = tab.icon;
              const selected = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  id={`showcase-tab-${tab.id}`}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  aria-controls={`showcase-panel-${tab.id}`}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex flex-1 min-w-[150px] h-11 items-center justify-center gap-2 rounded-[8px] px-4 text-[15px] font-medium transition-colors cursor-pointer ${
                    selected
                      ? "bg-[var(--accent-primary)] text-[var(--accent-primary-fg)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--nav-hover-bg)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div
            id={`showcase-panel-${current.id}`}
            role="tabpanel"
            aria-labelledby={`showcase-tab-${current.id}`}
            className="rounded-[16px] border border-[var(--border-primary)] bg-[var(--bg-surface)] p-6 sm:p-8 space-y-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
              <p className="text-[15px] leading-[1.55] text-[var(--text-secondary)] max-w-[820px]">
                {current.summary}
              </p>
              <span className="rounded-full border border-[var(--border-primary)] bg-[var(--bg-secondary)] px-3 py-1 text-[12px] font-medium text-[var(--text-muted)]">
                Illustrative Layout Preview
              </span>
            </div>

            {activeTab === "dashboard" && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    { label: "Analyzed Subset", val: "100,000", note: "Illustrative held-out slice", tone: "text-[var(--text-primary)]" },
                    { label: "Flagged Indicators", val: "Thresholded", note: "One-Class SVM distance >= tau", tone: "text-[var(--status-danger)]" },
                    { label: "Account Risk Tiers", val: "Low · Med · High", note: "Aggregated profile view", tone: "text-[var(--status-warning)]" },
                    { label: "Replay State", val: "Chronological", note: "Pause / resume / speed controls", tone: "text-[var(--accent-primary-text)]" },
                  ].map((kpi) => (
                    <div
                      key={kpi.label}
                      className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4 space-y-1"
                    >
                      <p className="text-[13px] font-medium text-[var(--text-secondary)]">
                        {kpi.label}
                      </p>
                      <p className={`font-mono text-[22px] font-semibold ${kpi.tone}`}>
                        {kpi.val}
                      </p>
                      <p className="text-[12px] text-[var(--text-muted)]">{kpi.note}</p>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-7 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4 space-y-3">
                    <div className="flex items-center justify-between text-[13px] font-medium text-[var(--text-primary)]">
                      <span>Transaction Volume vs Flagged Indicators (Unit-Separated)</span>
                      <span className="font-mono text-[12px] text-[var(--text-muted)]">6h buckets</span>
                    </div>
                    <div className="flex items-end gap-2 h-28 pt-2">
                      {[42, 68, 55, 84, 62, 48, 76, 58].map((h, i) => (
                        <div key={i} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                          <div
                            className="w-full rounded-t-[4px] bg-[var(--accent-primary)]/40 border-t-2 border-[var(--accent-primary)]"
                            style={{ height: `${h}%` }}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="lg:col-span-5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4 space-y-3">
                    <p className="text-[13px] font-medium text-[var(--text-primary)]">
                      Risk Distribution Across All Intervals (0–100)
                    </p>
                    <div className="space-y-2 text-[12px] font-mono">
                      {[
                        { band: "0–20 (Low)", w: "78%", color: "bg-[var(--status-positive)]" },
                        { band: "20–40 (Elevated)", w: "86%", color: "bg-[var(--accent-primary)]" },
                        { band: "40–70 (Medium)", w: "22%", color: "bg-[var(--status-warning)]" },
                        { band: "70–85 (High)", w: "34%", color: "bg-[var(--status-danger)]" },
                        { band: "85–100 (Critical)", w: "6%", color: "bg-[var(--status-danger)]" },
                      ].map((row) => (
                        <div key={row.band} className="flex items-center gap-2.5">
                          <span className="w-28 shrink-0 text-[var(--text-secondary)]">
                            {row.band}
                          </span>
                          <div className="flex-1 h-2 rounded-full bg-[var(--bg-app)] overflow-hidden">
                            <div className={`h-full rounded-full ${row.color}`} style={{ width: row.w }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "graph" && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                <div className="lg:col-span-8 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-app)] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <span className="font-mono text-[12px] text-[var(--text-secondary)]">
                      Modes: 3D WebGL (Three.js) · 2D Forensic (Cytoscape.js)
                    </span>
                    <span className="font-mono text-[12px] text-[var(--accent-primary-text)]">
                      Hub Node Highlighted
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-3 text-center text-[13px]">
                    <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
                      <p className="font-semibold text-[var(--text-primary)]">Originators</p>
                      <p className="text-[12px] text-[var(--text-muted)] mt-1">Inbound sources</p>
                    </div>
                    <div className="rounded-[8px] border border-[var(--accent-primary)] bg-[var(--accent-subtle-bg)] p-3">
                      <p className="font-semibold text-[var(--accent-primary-text)]">Bridge Account</p>
                      <p className="text-[12px] text-[var(--text-secondary)] mt-1">High betweenness</p>
                    </div>
                    <div className="rounded-[8px] border border-[var(--status-danger)]/40 bg-[var(--status-danger-bg)] p-3">
                      <p className="font-semibold text-[var(--status-danger)]">Flagged Corridor</p>
                      <p className="text-[12px] text-[var(--text-secondary)] mt-1">Targeted review</p>
                    </div>
                  </div>
                </div>
                <div className="lg:col-span-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4 space-y-2.5 text-[14px]">
                  <p className="font-semibold text-[var(--text-primary)]">
                    Supported Graph Controls
                  </p>
                  <ul className="space-y-2 text-[var(--text-secondary)] text-[14px]">
                    <li>• 1–2 hop neighbourhood expansion</li>
                    <li>• Risk score &amp; amount threshold sliders</li>
                    <li>• Snapshot timeline playback filter</li>
                    <li>• Attach graph evidence directly to cases</li>
                  </ul>
                </div>
              </div>
            )}

            {activeTab === "xai" && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {[
                    {
                      layer: "Layer 1 — Statistical Deviations",
                      detail:
                        "Compares transaction and account features against Z-scores of the training normal distribution.",
                    },
                    {
                      layer: "Layer 2 — OCSVM Sensitivity & KernelSHAP",
                      detail:
                        "Measures directional boundary margin shifts and optional conditional KernelSHAP attributions.",
                    },
                    {
                      layer: "Layer 3 — Causal Network Evidence",
                      detail:
                        "Summarizes sender/receiver historical degrees, community co-membership and velocity bursts.",
                    },
                  ].map((item) => (
                    <div
                      key={item.layer}
                      className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4 space-y-2"
                    >
                      <p className="font-semibold text-[15px] text-[var(--text-primary)]">
                        {item.layer}
                      </p>
                      <p className="text-[14px] leading-[1.55] text-[var(--text-secondary)]">
                        {item.detail}
                      </p>
                    </div>
                  ))}
                </div>
                <p className="text-[13px] text-[var(--text-muted)]">
                  Model predictions preserve epistemic boundaries: raw anomaly scores are never presented as calibrated probabilities or definitive legal proof.
                </p>
              </div>
            )}

            {activeTab === "ai" && (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                <div className="md:col-span-5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4 space-y-2.5">
                  <p className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[var(--text-muted)]">
                    Illustrative Copilot Prompt
                  </p>
                  <div className="rounded-[10px] border border-[var(--border-primary)] bg-[var(--bg-selected)] p-3 text-[14px] text-[var(--text-primary)]">
                    Summarize flagged anomalies in this transaction cluster and highlight key Z-score drivers.
                  </div>
                  <p className="text-[13px] text-[var(--text-muted)]">
                    Uses authenticated read-only server tools & page context. Never enabled on public pages.
                  </p>
                </div>
                <div className="md:col-span-7 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4 space-y-2.5">
                  <p className="text-[12px] font-semibold uppercase tracking-[0.04em] text-[var(--accent-primary-text)]">
                    Grounded Copilot Output (Illustrative)
                  </p>
                  <p className="text-[14px] leading-[1.6] text-[var(--text-secondary)]">
                    Observed transfers show elevated amount ratio deviations vs baseline normals and cross-bank routing across Cluster CL-0001. Anomaly indicators support prioritization and require human analyst verification.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <span className="rounded-full border border-[var(--border-primary)] bg-[var(--bg-surface)] px-2.5 py-0.5 font-mono text-[12px] text-[var(--text-secondary)]">
                      Verified Evidence Link · XAI Dossier
                    </span>
                    <span className="rounded-full border border-[var(--border-primary)] bg-[var(--bg-surface)] px-2.5 py-0.5 font-mono text-[12px] text-[var(--text-secondary)]">
                      Streaming Gemini Flash
                    </span>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "ml" && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  {
                    title: "One-Class SVM (Primary)",
                    desc: "Fitted strictly on normal training transactions with Tier 1, Tier 2, and Tier 3 feature ablation runs.",
                  },
                  {
                    title: "Isolation Forest & LOF",
                    desc: "Side-by-side unsupervised outlier benchmarks scored across validation, test, and unseen typology partitions.",
                  },
                  {
                    title: "Version Registry & Artifacts",
                    desc: "SHA-256 verified Joblib bundles with model promotion controls for downstream scoring & replay.",
                  },
                ].map((card) => (
                  <div
                    key={card.title}
                    className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-4 space-y-2"
                  >
                    <p className="font-semibold text-[15px] text-[var(--text-primary)]">
                      {card.title}
                    </p>
                    <p className="text-[14px] leading-[1.55] text-[var(--text-secondary)]">
                      {card.desc}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
