"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowRight, ChevronLeft, ChevronRight, Info, Network, UserCheck } from "lucide-react";
import { CommandCenterShell } from "@/components/layout/CommandCenterShell";
import { useTheme } from "@/components/providers/AppProviders";
import { useAssistantPageContext } from "@/components/ai/AssistantProvider";
import { PanelBody, PanelHeader, PanelTitle, SurfacePanel } from "@/components/ui/SurfacePanel";
import { Button, buttonVariants } from "@/components/ui/Button";
import { SearchInput } from "@/components/ui/Input";
import { RiskIndicator } from "@/components/ui/RiskIndicator";
import { EmptyState, ErrorState } from "@/components/ui/FeedbackStates";
import {
  PageLoader,
  RefreshIndicator,
  SkeletonCard,
  SkeletonChart,
  SkeletonList,
} from "@/components/shared/loading";
import { PlotlyChart } from "@/components/charts/PlotlyChart";
import { platformApi } from "@/lib/api/platform";
import { getChartPalette } from "@/lib/theme/palette";

function AccountIntelligenceContent() {
  const searchParams = useSearchParams();
  const { user, theme } = useTheme();

  const urlSearch = searchParams.get("search") ?? "";
  const urlId = searchParams.get("id");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState(urlSearch);
  const [riskTier, setRiskTier] = useState<string>("");
  const [selectedId, setSelectedId] = useState<string | null>(urlId);
  const [txPage, setTxPage] = useState(1);
  const [prevUrlSearch, setPrevUrlSearch] = useState(urlSearch);
  const [prevUrlId, setPrevUrlId] = useState(urlId);

  if (prevUrlSearch !== urlSearch) {
    setPrevUrlSearch(urlSearch);
    setSearch(urlSearch);
    setPage(1);
    if (!urlId) setSelectedId(null);
  }
  if (prevUrlId !== urlId) {
    setPrevUrlId(urlId);
    setSelectedId(urlId);
    setTxPage(1);
  }

  const listQuery = useQuery({
    queryKey: ["accounts", "list", page, search, riskTier],
    queryFn: () =>
      platformApi.listAccounts({
        page,
        page_size: 15,
        search: search.trim() || undefined,
        risk_tier: riskTier || undefined,
      }),
    enabled: Boolean(user),
    placeholderData: keepPreviousData,
  });

  const activeAccountId = selectedId ?? listQuery.data?.items?.[0]?.id ?? null;

  const profileQuery = useQuery({
    queryKey: ["accounts", "profile", activeAccountId],
    queryFn: () => platformApi.getAccountProfile(activeAccountId!),
    enabled: Boolean(activeAccountId),
  });

  const acctTxQuery = useQuery({
    queryKey: ["accounts", "tx", activeAccountId, txPage],
    queryFn: () => platformApi.getAccountTransactions(activeAccountId!, txPage, 12),
    enabled: Boolean(activeAccountId),
  });

  const neighborsQuery = useQuery({
    queryKey: ["accounts", "neighbors", activeAccountId],
    queryFn: () => platformApi.getAccountNeighbors(activeAccountId!, 1, 60),
    enabled: Boolean(activeAccountId),
  });

  const prof = profileQuery.data as Record<string, unknown> | undefined;
  const cp = getChartPalette(theme);

  useAssistantPageContext(
    activeAccountId
      ? {
          context_type: "account",
          context_id: activeAccountId,
          label: `Account ${String((prof?.canonical_account_id as string | undefined) || activeAccountId.slice(0, 8))}`,
          route: "/accounts",
        }
      : {
          context_type: "accounts",
          label: "Account Intelligence",
          route: "/accounts",
        }
  );

  return (
    <CommandCenterShell
      pageTitle="Account Intelligence"
      subtitle="Review account risk profiles, transaction volume baselines, and connected counterparties."
      breadcrumbs={[{ label: "Workspace", href: "/dashboard" }, { label: "Account Intelligence" }]}
    >
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Search & Account Directory (4 cols) */}
        <SurfacePanel className="xl:col-span-4">
          <PanelHeader>
            <PanelTitle>Account Directory</PanelTitle>
            <span className="font-mono text-[13px] text-[var(--text-muted)]">
              {(listQuery.data?.total ?? 0).toLocaleString()}
            </span>
          </PanelHeader>
          <PanelBody className="space-y-3">
            <div className="flex flex-col sm:flex-row xl:flex-col gap-2.5">
              <SearchInput
                value={search}
                loading={listQuery.isFetching && Boolean(search.trim())}
                onClear={() => {
                  setSearch("");
                  setPage(1);
                }}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search accounts..."
              />
              <select
                aria-label="Filter by account risk tier"
                value={riskTier}
                onChange={(e) => {
                  setRiskTier(e.target.value);
                  setPage(1);
                }}
                className="h-11 rounded-[8px] border border-[var(--border-interactive)] bg-[var(--bg-secondary)] px-3.5 text-[15px] text-[var(--text-primary)]"
              >
                <option value="">All Risk Tiers</option>
                {["Critical", "High", "Medium", "Low"].map((t) => (
                  <option key={t} value={t}>{t} Risk</option>
                ))}
              </select>
            </div>

            {listQuery.isLoading && !listQuery.data ? (
              <SkeletonList items={6} />
            ) : listQuery.isError && !listQuery.data ? (
              <ErrorState title="Account query failed" message="Unable to fetch accounts." onRetry={() => void listQuery.refetch()} />
            ) : (listQuery.data?.items.length ?? 0) === 0 ? (
              <EmptyState icon={UserCheck} title="No matching accounts" description="Adjust search query or tier filter." />
            ) : (
              <div className="space-y-1.5">
                {listQuery.data?.items.map((a) => {
                  const active = a.id === activeAccountId;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(a.id);
                        setTxPage(1);
                      }}
                      className={`w-full text-left rounded-[8px] border p-3 transition-colors cursor-pointer ${
                        active
                          ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/10"
                          : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-primary)]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[13px] font-semibold text-[var(--text-primary)] truncate">
                          {a.canonical_account_id}
                        </span>
                        <RiskIndicator tier={a.risk_tier} score={a.account_risk_score} compact />
                      </div>
                      <div className="mt-1.5 flex items-center justify-between text-[13px] text-[var(--text-secondary)]">
                        <span className="truncate">{a.entity_name ?? `Bank ${a.bank_code}`}</span>
                        <span className="font-mono tabular-nums">
                          {a.total_out_tx + a.total_in_tx} txs
                        </span>
                      </div>
                    </button>
                  );
                })}
                <div className="flex items-center justify-between pt-2 text-[13px]">
                  <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                    <ChevronLeft className="h-3.5 w-3.5" /> Prev
                  </Button>
                  <span className="font-mono text-[13px] text-[var(--text-muted)]">Page {page}</span>
                  <Button variant="outline" size="sm" disabled={!listQuery.data?.has_next} onClick={() => setPage((p) => p + 1)}>
                    Next <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            )}
          </PanelBody>
        </SurfacePanel>

        {/* Detailed Account Intelligence Profile (8 cols) */}
        <div className="xl:col-span-8 space-y-5">
          {profileQuery.isLoading || (profileQuery.isFetching && String(prof?.id ?? "") !== activeAccountId) ? (
            <div className="space-y-5">
              <SkeletonCard lines={4} showAction />
              <SkeletonChart variant="bar" height={210} />
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <SkeletonList items={4} />
                <SkeletonList items={4} />
              </div>
            </div>
          ) : !prof ? (
            <EmptyState
              icon={UserCheck}
              title="Select an account to investigate"
              description="Choose any canonical account from the directory to inspect behavioural and graph telemetry."
            />
          ) : (
            <>
              <SurfacePanel>
                <PanelHeader>
                  <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <PanelTitle className="font-mono">{String(prof.canonical_account_id)}</PanelTitle>
                      <RiskIndicator
                        tier={String(prof.risk_tier)}
                        score={Number(prof.account_risk_score ?? 0)}
                      />
                    </div>
                    <p className="mt-1 text-[14px] text-[var(--text-secondary)]">
                      {prof.entity_name ? String(prof.entity_name) : `Financial Institution ${String(prof.bank_code)}`} | Unique Counterparties:{" "}
                      <span className="font-mono text-[var(--text-primary)]">{String(prof.unique_counterparties)}</span> | Open Alerts:{" "}
                      <span className="font-mono text-[var(--status-danger)]">{String(prof.open_alerts_count ?? 0)}</span>
                    </p>
                  </div>
                  <Link
                    href={`/graph?seed=${encodeURIComponent(String(prof.id))}`}
                    className={buttonVariants({ variant: "primary", size: "sm" })}
                  >
                    <Network className="h-3.5 w-3.5" />
                    Explore in Graph
                  </Link>
                </PanelHeader>
                <PanelBody className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)] border-y border-[var(--border-subtle)] py-3">
                    <div className="pr-3 pb-2 sm:pb-0">
                      <p className="text-[12px] font-semibold uppercase tracking-[0.03em] text-[var(--text-muted)]">Outgoing Volume</p>
                      <p className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--text-primary)]">
                        ${Number(prof.total_out_usd ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                      </p>
                      <p className="font-mono text-[13px] text-[var(--text-secondary)]">{String(prof.total_out_tx)} tx</p>
                    </div>
                    <div className="sm:pl-4 pr-3 py-2 sm:py-0">
                      <p className="text-[12px] font-semibold uppercase tracking-[0.03em] text-[var(--text-muted)]">Incoming Volume</p>
                      <p className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--text-primary)]">
                        ${Number(prof.total_in_usd ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                      </p>
                      <p className="font-mono text-[13px] text-[var(--text-secondary)]">{String(prof.total_in_tx)} tx</p>
                    </div>
                    <div className="sm:pl-4 pr-3 py-2 sm:py-0">
                      <p className="text-[12px] font-semibold uppercase tracking-[0.03em] text-[var(--text-muted)]">Self-Loop Transfers</p>
                      <p className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--text-primary)]">
                        {String(prof.self_loop_count ?? 0)}
                      </p>
                      <p className="text-[13px] text-[var(--text-secondary)]">Excluded from topology</p>
                    </div>
                    <div className="sm:pl-4 pt-2 sm:pt-0">
                      <p className="text-[12px] font-semibold uppercase tracking-[0.03em] text-[var(--text-muted)]">Peak 7d Velocity</p>
                      <p className="mt-1 font-mono text-base font-semibold tabular-nums text-[var(--text-primary)]">
                        {String((prof.behaviour_baseline as Record<string, unknown>)?.tx_count_7d_peak ?? 0)}
                      </p>
                      <p className="text-[13px] text-[var(--text-secondary)]">Historical window</p>
                    </div>
                  </div>

                  {/* Honest ATO Data Limitation Disclosure */}
                  <div className="flex items-start gap-2.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-3.5 text-[13px] text-[var(--text-secondary)]">
                    <Info className="h-4 w-4 shrink-0 text-[var(--accent-primary)] mt-0.5" />
                    <span>{String(prof.ato_limitation_note)}</span>
                  </div>

                  <PlotlyChart
                    height={210}
                    ariaSummary="Bar comparison of total incoming versus outgoing USD volume for this account."
                    data={[
                      {
                        x: ["Outgoing USD", "Incoming USD"],
                        y: [Number(prof.total_out_usd ?? 0), Number(prof.total_in_usd ?? 0)],
                        type: "bar",
                        marker: { color: [cp.primaryAccent, cp.secondaryAccent] },
                      },
                    ]}
                    layout={{ margin: { l: 55, r: 16, t: 14, b: 34 }, showlegend: false }}
                  />
                </PanelBody>
              </SurfacePanel>

              {/* Connected Accounts & Account Transaction History */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
                <SurfacePanel className="flex flex-col">
                  <PanelHeader>
                    <PanelTitle>Connected Counterparties ({neighborsQuery.data?.edges.length ?? 0})</PanelTitle>
                    <Link
                      href={`/graph?seed=${encodeURIComponent(String(prof.id))}`}
                      className={buttonVariants({ variant: "ghost", size: "sm" })}
                    >
                      Graph <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </PanelHeader>
                  <PanelBody className="flex-1">
                    {neighborsQuery.isLoading ? (
                      <SkeletonList items={4} />
                    ) : (neighborsQuery.data?.edges.length ?? 0) === 0 ? (
                      <EmptyState icon={Network} title="Isolated account" description="No inter-account edges recorded in operational slice." />
                    ) : (
                      <div className="space-y-2 h-64 overflow-y-auto pr-1">
                        {neighborsQuery.data?.edges.slice(0, 15).map((e) => (
                          <div
                            key={e.id}
                            className="flex items-center justify-between rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-[13px]"
                          >
                            <div className="min-w-0 pr-2">
                              <p className="font-mono text-[13px] truncate text-[var(--text-primary)]">
                                {e.source} &rarr; {e.target}
                              </p>
                              <p className="font-mono text-[12px] text-[var(--text-muted)]">
                                {e.tx_count} txs | ${e.total_amount_usd.toLocaleString()} USD
                              </p>
                            </div>
                            <RiskIndicator tier={e.risk_tier} score={e.risk_score} compact />
                          </div>
                        ))}
                      </div>
                    )}
                  </PanelBody>
                </SurfacePanel>

                <SurfacePanel className="flex flex-col">
                  <PanelHeader>
                    <div className="flex items-center gap-2.5">
                      <PanelTitle>Account Transaction Ledger</PanelTitle>
                      <RefreshIndicator active={acctTxQuery.isFetching && !acctTxQuery.isLoading} label="Updating..." />
                    </div>
                    <span className="font-mono text-[13px] text-[var(--text-muted)]">
                      {acctTxQuery.data?.total ?? 0} rows
                    </span>
                  </PanelHeader>
                  <PanelBody className="flex-1 flex flex-col justify-between space-y-2">
                    {acctTxQuery.isLoading ? (
                      <SkeletonList items={4} />
                    ) : (acctTxQuery.data?.items.length ?? 0) === 0 ? (
                      <EmptyState icon={UserCheck} title="No transactions found" description="No transactions linked to this account in operational slice." />
                    ) : (
                      <>
                        <div className="space-y-2 h-60 overflow-y-auto pr-1">
                          {acctTxQuery.data?.items.map((t) => (
                            <div
                              key={t.id}
                              className="flex items-center justify-between rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-[13px]"
                            >
                              <div className="min-w-0 pr-2">
                                <p className="font-mono text-[13px] truncate text-[var(--text-primary)]">
                                  {t.canonical_from} &rarr; {t.canonical_to}
                                </p>
                                <p className="font-mono text-[12px] text-[var(--text-muted)]">
                                  {t.payment_format} | {t.amount_paid.toLocaleString()} {t.payment_currency}
                                </p>
                              </div>
                              <RiskIndicator score={t.composite_risk_score} compact />
                            </div>
                          ))}
                        </div>
                        <div className="flex items-center justify-between pt-1 text-[13px]">
                          <Button variant="outline" size="sm" disabled={txPage <= 1} onClick={() => setTxPage((p) => p - 1)}>
                            Prev
                          </Button>
                          <span className="font-mono text-[13px] text-[var(--text-muted)]">Page {txPage}</span>
                          <Button variant="outline" size="sm" disabled={!acctTxQuery.data?.has_next} onClick={() => setTxPage((p) => p + 1)}>
                            Next
                          </Button>
                        </div>
                      </>
                    )}
                  </PanelBody>
                </SurfacePanel>
              </div>
            </>
          )}
        </div>
      </div>
    </CommandCenterShell>
  );
}

export default function AccountIntelligencePage() {
  return (
    <Suspense fallback={<PageLoader message="Loading Account Intelligence..." />}>
      <AccountIntelligenceContent />
    </Suspense>
  );
}
