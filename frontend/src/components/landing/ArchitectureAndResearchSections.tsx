import React from "react";
import {
  TECH_STACK_LAYERS,
  VERIFIED_RESEARCH_BENCHMARKS,
  WORKFLOW_STAGES,
} from "@/components/landing/landingData";

export function WorkflowSection() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="workflow-heading"
      className="scroll-mt-24 py-16 sm:py-20 lg:py-24 border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)]"
    >
      <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-10 xl:px-12 space-y-12">
        <div className="max-w-[740px] space-y-4">
          <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-primary-text)]">
            Analytical Pipeline
          </p>
          <h2
            id="workflow-heading"
            className="font-heading text-[30px] sm:text-[38px] lg:text-[42px] font-bold tracking-[-0.025em] leading-[1.15] text-[var(--text-primary)]"
          >
            From financial data to actionable evidence.
          </h2>
          <p className="text-[16px] sm:text-[18px] leading-[1.6] text-[var(--text-secondary)]">
            Six strictly chronological stages prevent data leakage while taking
            investigators from raw ledger entries to verified audit dossiers.
          </p>
        </div>

        <ol className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {WORKFLOW_STAGES.map((stage) => (
            <li
              key={stage.step}
              className="rounded-[16px] border border-[var(--border-primary)] bg-[var(--bg-surface)] p-6 space-y-3"
            >
              <div className="flex items-center gap-3">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-[8px] bg-[var(--accent-subtle-bg)] font-mono text-[13px] font-semibold text-[var(--accent-primary-text)]">
                  {stage.step}
                </span>
                <h3 className="font-heading text-[20px] font-semibold text-[var(--text-primary)]">
                  {stage.title}
                </h3>
              </div>
              <p className="text-[15px] leading-[1.6] text-[var(--text-secondary)]">
                {stage.description}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function TechnologySection() {
  return (
    <section
      id="technology"
      aria-labelledby="tech-heading"
      className="scroll-mt-24 py-16 sm:py-20 lg:py-24 border-t border-[var(--border-subtle)]"
    >
      <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-10 xl:px-12 space-y-12">
        <div className="max-w-[740px] space-y-4">
          <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-primary-text)]">
            Verified Stack &amp; System Design
          </p>
          <h2
            id="tech-heading"
            className="font-heading text-[30px] sm:text-[38px] lg:text-[42px] font-bold tracking-[-0.025em] leading-[1.15] text-[var(--text-primary)]"
          >
            Engineered with full-stack separation of concerns.
          </h2>
          <p className="text-[16px] sm:text-[18px] leading-[1.6] text-[var(--text-secondary)]">
            A decoupled Next.js frontend communicates via verified JWTs with an
            asynchronous FastAPI ML &amp; graph backend backed by Supabase PostgreSQL,
            Authentication, Realtime and private Storage.
          </p>
        </div>

        {/* Clean High-Level System Architecture Diagram (Theme-Aware SVG) */}
        <div className="rounded-[16px] border border-[var(--border-primary)] bg-[var(--bg-surface)] p-5 sm:p-7">
          <p className="text-[13px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)] mb-4">
            High-Level System Flow
          </p>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-stretch text-[14px]">
            <div className="rounded-[12px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] p-4 space-y-1.5">
              <p className="font-mono text-[12px] font-semibold text-[var(--accent-primary-text)]">
                CLIENT TIER
              </p>
              <p className="font-heading text-[17px] font-semibold text-[var(--text-primary)]">
                Next.js Workspace
              </p>
              <p className="text-[13px] text-[var(--text-secondary)]">
                2D/3D Graph UI, XAI Workbench, Case Dossiers
              </p>
            </div>
            <div className="rounded-[12px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] p-4 space-y-1.5">
              <p className="font-mono text-[12px] font-semibold text-[var(--accent-primary-text)]">
                API GATEWAY
              </p>
              <p className="font-heading text-[17px] font-semibold text-[var(--text-primary)]">
                FastAPI Services
              </p>
              <p className="text-[13px] text-[var(--text-secondary)]">
                JWKS auth checks, scoring, replay &amp; PDF export
              </p>
            </div>
            <div className="rounded-[12px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] p-4 space-y-1.5">
              <p className="font-mono text-[12px] font-semibold text-[var(--accent-primary-text)]">
                INTELLIGENCE CORE
              </p>
              <p className="font-heading text-[17px] font-semibold text-[var(--text-primary)]">
                Scikit-learn + NetworkX
              </p>
              <p className="text-[13px] text-[var(--text-secondary)]">
                One-Class SVM inference &amp; directed graph analytics
              </p>
            </div>
            <div className="rounded-[12px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] p-4 space-y-1.5">
              <p className="font-mono text-[12px] font-semibold text-[var(--accent-primary-text)]">
                PERSISTENCE &amp; RLS
              </p>
              <p className="font-heading text-[17px] font-semibold text-[var(--text-primary)]">
                Supabase Platform
              </p>
              <p className="text-[13px] text-[var(--text-secondary)]">
                PostgreSQL, Auth, Realtime streams &amp; private buckets
              </p>
            </div>
          </div>
        </div>

        {/* Technology Stack Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-5">
          {TECH_STACK_LAYERS.map((group) => (
            <div
              key={group.layer}
              className="rounded-[14px] border border-[var(--border-primary)] bg-[var(--bg-surface)] p-5 space-y-3"
            >
              <h3 className="font-heading text-[18px] font-semibold text-[var(--text-primary)]">
                {group.layer}
              </h3>
              <p className="text-[13px] leading-[1.5] text-[var(--text-secondary)]">
                {group.summary}
              </p>
              <ul className="space-y-1.5 pt-1 text-[14px] font-medium text-[var(--text-primary)]">
                {group.items.map((tech) => (
                  <li key={tech} className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)] shrink-0"
                    />
                    <span>{tech}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function ResearchSection() {
  return (
    <section
      aria-labelledby="research-heading"
      className="py-16 sm:py-20 lg:py-24 border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)]"
    >
      <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-10 xl:px-12 space-y-10">
        <div className="max-w-[780px] space-y-4">
          <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-primary-text)]">
            Scientific Evaluation &amp; Methodology
          </p>
          <h2
            id="research-heading"
            className="font-heading text-[30px] sm:text-[38px] lg:text-[42px] font-bold tracking-[-0.025em] leading-[1.15] text-[var(--text-primary)]"
          >
            Built on explainable, measurable intelligence.
          </h2>
          <p className="text-[16px] sm:text-[18px] leading-[1.6] text-[var(--text-secondary)]">
            Models are trained exclusively on benign samples from chronological
            training windows of IBM Transactions for AML (HI-Small) and evaluated
            on the held-out Test partition (~1.015M records, 0.177% illicit prevalence).
            Severe class imbalance demonstrates why anomaly scores serve analyst
            prioritization rather than headline accuracy claims.
          </p>
        </div>

        {/* Genuine Measured Held-Out Benchmarks */}
        <div className="rounded-[16px] border border-[var(--border-primary)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="border-b border-[var(--border-subtle)] px-6 py-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-heading text-[18px] font-semibold text-[var(--text-primary)]">
                Held-Out Chronological Test Split Benchmarks (IBM AML HI-Small)
              </h3>
              <p className="text-[13px] text-[var(--text-secondary)] mt-0.5">
                Identical ~1.015M Test partition · Train-only FX normalization · No label leakage
              </p>
            </div>
            <span className="font-mono text-[12px] text-[var(--text-muted)]">
              Positive Prevalence: 0.177%
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-[var(--border-primary)] bg-[var(--bg-secondary)] text-[13px] font-semibold text-[var(--text-secondary)]">
                  <th className="h-12 px-6">Model Experiment</th>
                  <th className="h-12 px-4">Feature Set</th>
                  <th className="h-12 px-4">Train Fit</th>
                  <th className="h-12 px-4 text-right">PR-AUC (AP)</th>
                  <th className="h-12 px-4 text-right">Recall</th>
                  <th className="h-12 px-4 text-right">FPR</th>
                  <th className="h-12 px-6 text-right">Train Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] text-[14px]">
                {VERIFIED_RESEARCH_BENCHMARKS.map((row) => (
                  <tr
                    key={row.experiment}
                    className={
                      "active" in row && row.active
                        ? "bg-[var(--nav-active-bg)]/60"
                        : "hover:bg-[var(--nav-hover-bg)]"
                    }
                  >
                    <td className="py-3.5 px-6 font-medium text-[var(--text-primary)] whitespace-nowrap">
                      {row.experiment}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[13px] text-[var(--text-secondary)] whitespace-nowrap">
                      {row.tier}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[13px] text-[var(--text-secondary)] whitespace-nowrap">
                      {row.fitSamples}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[var(--text-primary)]">
                      {row.averagePrecision}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[var(--text-primary)]">
                      {row.recall}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                      {row.fpr}
                    </td>
                    <td className="py-3.5 px-6 text-right font-mono tabular-nums text-[var(--text-secondary)]">
                      {row.runtimeSec}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
