import React from "react";
import {
  Activity,
  BrainCircuit,
  BriefcaseBusiness,
  ChartNoAxesCombined,
  CheckCircle2,
  Database,
  FileChartColumn,
  FlaskConical,
  LayoutDashboard,
  Network,
  PlayCircle,
  ShieldAlert,
  Sparkles,
  Users,
  XCircle,
} from "lucide-react";
import {
  CORE_FEATURES,
  LandingFeatureItem,
  PLATFORM_HIGHLIGHTS,
} from "@/components/landing/landingData";

const FEATURE_ICON_MAP = {
  LayoutDashboard,
  Activity,
  PlayCircle,
  Sparkles,
  Network,
  Users,
  ShieldAlert,
  BrainCircuit,
  BriefcaseBusiness,
  FileChartColumn,
  Database,
  FlaskConical,
  ChartNoAxesCombined,
} as const;

const GROUPS: LandingFeatureItem["group"][] = [
  "Workspace",
  "AI Assistance",
  "Fraud Intelligence",
  "Investigation",
  "Machine Learning",
];

export function CapabilityHighlights() {
  return (
    <section
      aria-label="Platform Capability Highlights"
      className="border-y border-[var(--border-subtle)] bg-[var(--bg-surface)] py-8 sm:py-10"
    >
      <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-10 xl:px-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
          {PLATFORM_HIGHLIGHTS.map((item) => (
            <div key={item.value} className="space-y-1.5">
              <p className="font-mono text-[13px] font-semibold uppercase tracking-[0.06em] text-[var(--accent-primary-text)]">
                {item.value}
              </p>
              <h2 className="font-heading text-[20px] font-semibold text-[var(--text-primary)]">
                {item.label}
              </h2>
              <p className="text-[14px] leading-[1.55] text-[var(--text-secondary)]">
                {item.detail}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function ProductIntroduction() {
  return (
    <section
      aria-labelledby="intro-heading"
      className="py-16 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-10 xl:px-12 space-y-10">
        <div className="max-w-[780px] space-y-4">
          <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-primary-text)]">
            Why Graph + One-Class Classification
          </p>
          <h2
            id="intro-heading"
            className="font-heading text-[30px] sm:text-[38px] lg:text-[42px] font-bold tracking-[-0.025em] leading-[1.15] text-[var(--text-primary)]"
          >
            Financial intelligence beyond traditional fraud detection.
          </h2>
          <p className="text-[16px] sm:text-[18px] leading-[1.6] text-[var(--text-secondary)]">
            Evaluating single transfers in isolation misses coordinated multi-hop
            layering, sudden velocity changes, and emerging anomalies that have
            no historical attack signature. FraudGraph AI treats anomaly scores
            as structured starting indicators—combining One-Class SVM models,
            NetworkX graph analysis, and explainable evidence inside one workspace.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-[16px] border border-[var(--border-primary)] bg-[var(--bg-surface)] p-6 sm:p-7 space-y-4">
            <div className="flex items-center gap-2.5 text-[16px] font-semibold text-[var(--text-primary)]">
              <XCircle className="h-5 w-5 text-[var(--text-muted)] shrink-0" aria-hidden="true" />
              <span>Conventional Single-Record Screening</span>
            </div>
            <ul className="space-y-3 text-[15px] leading-[1.55] text-[var(--text-secondary)]">
              <li>• Relies on rigid thresholds or labeled past attack signatures.</li>
              <li>• Overlooks structural intermediary hubs spanning multiple banks.</li>
              <li>• Surfaces opaque binary flags without mathematical feature context.</li>
            </ul>
          </div>

          <div className="rounded-[16px] border border-[var(--accent-primary)]/40 bg-[var(--bg-surface)] p-6 sm:p-7 space-y-4">
            <div className="flex items-center gap-2.5 text-[16px] font-semibold text-[var(--accent-primary-text)]">
              <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>FraudGraph AI Investigation Platform</span>
            </div>
            <ul className="space-y-3 text-[15px] leading-[1.55] text-[var(--text-primary)]">
              <li>• Fits One-Class SVM boundaries exclusively on normal baseline behaviour.</li>
              <li>• Enriches records with causal velocity and NetworkX structural features.</li>
              <li>• Pairs every alert with 3-layer XAI evidence and auditable case dossiers.</li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

export function CoreFeaturesSection() {
  return (
    <section
      id="features"
      aria-labelledby="features-heading"
      className="scroll-mt-24 py-16 sm:py-20 lg:py-24 border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)]"
    >
      <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-10 xl:px-12 space-y-14">
        <div className="max-w-[760px] space-y-4">
          <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-primary-text)]">
            Complete Capability Suite
          </p>
          <h2
            id="features-heading"
            className="font-heading text-[30px] sm:text-[38px] lg:text-[42px] font-bold tracking-[-0.025em] leading-[1.15] text-[var(--text-primary)]"
          >
            Thirteen integrated modules built for clarity and investigative depth.
          </h2>
          <p className="text-[16px] sm:text-[18px] leading-[1.6] text-[var(--text-secondary)]">
            Every workspace capability in FraudGraph AI maps cleanly from high-level
            anomaly telemetry down to individual account flows, model explanations,
            and verifiable PDF reports.
          </p>
        </div>

        <div className="space-y-12">
          {GROUPS.map((groupName) => {
            const items = CORE_FEATURES.filter((f) => f.group === groupName);
            return (
              <div key={groupName} className="space-y-5">
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
                  <h3 className="font-heading text-[20px] sm:text-[22px] font-semibold text-[var(--text-primary)]">
                    {groupName}
                  </h3>
                  <span className="font-mono text-[12px] text-[var(--text-muted)]">
                    {items.length} modules
                  </span>
                </div>

                <div
                  className={
                    items.length === 1
                      ? "grid grid-cols-1 gap-6"
                      : items.length === 2
                      ? "grid grid-cols-1 md:grid-cols-2 gap-6"
                      : items.length === 4
                      ? "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6"
                      : "grid grid-cols-1 md:grid-cols-3 gap-6"
                  }
                >
                  {items.map((item) => {
                    const Icon = FEATURE_ICON_MAP[item.iconName];
                    return (
                      <article
                        key={item.id}
                        className={`rounded-[16px] border p-6 sm:p-7 flex flex-col justify-between gap-4 transition-colors ${
                          item.featured
                            ? "border-[var(--accent-primary)]/45 bg-[var(--bg-surface)]"
                            : "border-[var(--border-primary)] bg-[var(--bg-surface)] hover:border-[var(--border-interactive)]"
                        }`}
                      >
                        <div className="space-y-3.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-[var(--accent-subtle-bg)] text-[var(--accent-primary-text)]">
                              <Icon className="h-5 w-5" aria-hidden="true" />
                            </span>
                            <span className="font-mono text-[12px] font-medium text-[var(--text-muted)]">
                              {item.number}
                            </span>
                          </div>
                          <h4 className="font-heading text-[20px] font-semibold leading-[1.25] text-[var(--text-primary)]">
                            {item.title}
                          </h4>
                          <p className="text-[15px] leading-[1.6] text-[var(--text-secondary)]">
                            {item.description}
                          </p>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
