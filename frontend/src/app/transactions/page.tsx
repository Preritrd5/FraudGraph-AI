"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ColumnDef } from "@tanstack/react-table";
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Download,
  Zap,
} from "lucide-react";
import { CommandCenterShell } from "@/components/layout/CommandCenterShell";
import { useTheme } from "@/components/providers/AppProviders";
import { useAssistantPageContext } from "@/components/ai/AssistantProvider";
import { HistoricalReplayController } from "@/components/transactions/HistoricalReplayController";
import {
  PanelBody,
  PanelHeader,
  PanelTitle,
  SurfacePanel,
} from "@/components/ui/SurfacePanel";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { Input, SearchInput } from "@/components/ui/Input";
import { RiskIndicator } from "@/components/ui/RiskIndicator";
import { DataTableFoundation } from "@/components/ui/DataTableFoundation";
import { Dialog, DialogContent, DrawerContent } from "@/components/ui/ModalAndDrawer";
import { EmptyState, ErrorState, useToast } from "@/components/ui/FeedbackStates";
import {
  PageLoader,
  RefreshIndicator,
  SkeletonCard,
  SkeletonTable,
} from "@/components/shared/loading";
import { ExplainabilityWorkbench } from "@/components/xai/ExplainabilityWorkbench";
import { usePlatformRealtime } from "@/hooks/usePlatformRealtime";
import { platformApi } from "@/lib/api/platform";
import type { TransactionRowDTO } from "@/types/platform";

function TransactionMonitorContent() {
  const searchParams = useSearchParams();
  const { user } = useTheme();
  const { pushToast } = useToast();
  const queryClient = useQueryClient();

  usePlatformRealtime(Boolean(user), user?.id ?? null);

  const urlSearch = searchParams.get("search") ?? "";
  const urlFlagged = searchParams.get("flagged") === "true";
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState(urlSearch);
  const [flaggedOnly, setFlaggedOnly] = useState(urlFlagged);
  const [prevUrlSearch, setPrevUrlSearch] = useState(urlSearch);
  const [prevUrlFlagged, setPrevUrlFlagged] = useState(urlFlagged);

  if (prevUrlSearch !== urlSearch || prevUrlFlagged !== urlFlagged) {
    setPrevUrlSearch(urlSearch);
    setPrevUrlFlagged(urlFlagged);
    setSearch(urlSearch);
    setFlaggedOnly(urlFlagged);
    setPage(1);
  }
  const [minRisk, setMinRisk] = useState<number>(0);
  const [paymentFormat, setPaymentFormat] = useState<string>("");
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null);
  const [probeOpen, setProbeOpen] = useState(false);

  // Live probe state
  const [probePayload, setProbePayload] = useState({
    from_bank_code: "010",
    from_account_raw: "8000F4580",
    to_bank_code: "099",
    to_account_raw: "PROBE_DEST_01",
    amount_paid: 145000,
    payment_currency: "US Dollar",
    amount_received: 145000,
    receiving_currency: "US Dollar",
    payment_format: "Wire",
    persist_simulated: false,
  });
  const [probeResult, setProbeResult] = useState<Record<string, unknown> | null>(null);

  useAssistantPageContext(
    selectedTxId
      ? {
          context_type: "transaction",
          context_id: selectedTxId,
          label: `Transaction ${selectedTxId.slice(0, 8)}`,
          route: "/transactions",
        }
      : {
          context_type: "transactions",
          label: "Transaction Monitor",
          route: "/transactions",
        }
  );

  const summaryQuery = useQuery({
    queryKey: ["analytics", "summary", user?.id],
    queryFn: () => platformApi.getAnalyticsSummary(),
    enabled: Boolean(user),
  });

  const txQuery = useQuery({
    queryKey: ["transactions", "feed", page, search, flaggedOnly, minRisk, paymentFormat],
    queryFn: () =>
      platformApi.listTransactions({
        page,
        page_size: 25,
        search: search.trim() || undefined,
        flagged_only: flaggedOnly,
        min_risk_score: minRisk,
        payment_format: paymentFormat || undefined,
      }),
    enabled: Boolean(user),
    placeholderData: keepPreviousData,
  });

  const txDetailQuery = useQuery({
    queryKey: ["transactions", "detail", selectedTxId],
    queryFn: () => platformApi.getTransactionDetail(selectedTxId!),
    enabled: Boolean(selectedTxId),
  });

  const activeDatasetId = summaryQuery.data?.dataset?.id;

  const liveProbeMutation = useMutation({
    mutationFn: () =>
      platformApi.scoreLiveTransaction({
        ...probePayload,
        dataset_id: activeDatasetId,
      }),
    onSuccess: (res) => {
      setProbeResult(res);
      if (probePayload.persist_simulated) {
        void queryClient.invalidateQueries({ queryKey: ["transactions"] });
        void queryClient.invalidateQueries({ queryKey: ["alerts"] });
        void queryClient.invalidateQueries({ queryKey: ["analytics"] });
      }
    },
    onError: (err) => {
      pushToast({
        title: "Live inference failed",
        description: err instanceof Error ? err.message : "Error",
        tone: "danger",
      });
    },
  });

  const handleExportCsv = () => {
    const rows = txQuery.data?.items ?? [];
    if (rows.length === 0) {
      pushToast({ title: "Nothing to export", description: "Load transaction rows first.", tone: "info" });
      return;
    }
    const esc = (v: unknown) => {
      const s = String(v ?? "");
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = [
      "id",
      "tx_timestamp",
      "canonical_from",
      "canonical_to",
      "amount_paid",
      "payment_currency",
      "payment_format",
      "composite_risk_score",
      "raw_anomaly_score",
      "is_flagged",
    ];
    const csv = [
      header.join(","),
      ...rows.map((r) =>
        [
          r.id,
          r.tx_timestamp,
          r.canonical_from,
          r.canonical_to,
          r.amount_paid,
          r.payment_currency,
          r.payment_format,
          r.composite_risk_score ?? "",
          r.raw_anomaly_score ?? "",
          r.is_flagged,
        ]
          .map(esc)
          .join(",")
      ),
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `fraudgraph_transactions_page_${page}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast({ title: "Transaction CSV exported", description: `${rows.length} rows downloaded.`, tone: "positive" });
  };

  const columns = useMemo<ColumnDef<TransactionRowDTO, unknown>[]>(
    () => [
      {
        accessorKey: "tx_timestamp",
        header: "Timestamp (UTC)",
        cell: ({ row }) => (
          <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)]">
            {new Date(row.original.tx_timestamp).toISOString().replace("T", " ").slice(0, 16)}
          </span>
        ),
      },
      {
        accessorKey: "canonical_from",
        header: "Sender Account",
        cell: ({ row }) => (
          <Link
            href={`/accounts?search=${encodeURIComponent(row.original.canonical_from)}`}
            className="font-mono text-xs text-[var(--accent-primary-text)] hover:underline"
          >
            {row.original.canonical_from}
          </Link>
        ),
      },
      {
        accessorKey: "canonical_to",
        header: "Receiver Account",
        cell: ({ row }) => (
          <Link
            href={`/accounts?search=${encodeURIComponent(row.original.canonical_to)}`}
            className="font-mono text-xs text-[var(--text-primary)] hover:underline"
          >
            {row.original.canonical_to}
          </Link>
        ),
      },
      {
        accessorKey: "amount_paid",
        header: "Paid Amount",
        cell: ({ row }) => (
          <div className="font-mono text-xs tabular-nums">
            {row.original.amount_paid.toLocaleString(undefined, { maximumFractionDigits: 2 })}{" "}
            <span className="text-[var(--text-muted)]">{row.original.payment_currency}</span>
          </div>
        ),
      },
      {
        accessorKey: "payment_format",
        header: "Channel",
        cell: ({ row }) => <Badge tone="neutral">{row.original.payment_format}</Badge>,
      },
      {
        accessorKey: "composite_risk_score",
        header: "Risk Indicator",
        cell: ({ row }) =>
          row.original.composite_risk_score !== null ? (
            <RiskIndicator score={row.original.composite_risk_score} />
          ) : (
            <span className="font-mono text-[13px] text-[var(--text-muted)]">Unscored</span>
          ),
      },
      {
        id: "actions",
        header: "",
        cell: ({ row }) => (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setSelectedTxId(row.original.id)}
          >
            Inspect
          </Button>
        ),
      },
    ],
    []
  );

  const txDetail = txDetailQuery.data as Record<string, unknown> | undefined;

  return (
    <CommandCenterShell
      pageTitle="Transaction Monitor"
      subtitle="Search financial transactions, apply risk filters, inspect anomaly telemetry, and export sliced records."
      breadcrumbs={[{ label: "Workspace", href: "/dashboard" }, { label: "Transaction Monitor" }]}
      fullWidth
      headerActions={
        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="outline" size="sm" onClick={handleExportCsv}>
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
          <Dialog open={probeOpen} onOpenChange={setProbeOpen}>
            <Button variant="primary" size="sm" onClick={() => setProbeOpen(true)}>
              <Zap className="h-3.5 w-3.5" />
              Live Inference Probe
            </Button>
          <DialogContent
            title="Live Transaction Inference Probe"
            description="Execute real-time causal feature extraction and active One-Class SVM scoring."
          >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-[14px]">
              <div>
                <label htmlFor="probe-from-bank" className="block mb-1.5 text-[13px] font-medium text-[var(--text-secondary)]">From Bank</label>
                <Input
                  id="probe-from-bank"
                  value={probePayload.from_bank_code}
                  onChange={(e) => setProbePayload({ ...probePayload, from_bank_code: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="probe-from-acct" className="block mb-1.5 text-[13px] font-medium text-[var(--text-secondary)]">From Account</label>
                <Input
                  id="probe-from-acct"
                  value={probePayload.from_account_raw}
                  onChange={(e) => setProbePayload({ ...probePayload, from_account_raw: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="probe-to-bank" className="block mb-1.5 text-[13px] font-medium text-[var(--text-secondary)]">To Bank</label>
                <Input
                  id="probe-to-bank"
                  value={probePayload.to_bank_code}
                  onChange={(e) => setProbePayload({ ...probePayload, to_bank_code: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="probe-to-acct" className="block mb-1.5 text-[13px] font-medium text-[var(--text-secondary)]">To Account</label>
                <Input
                  id="probe-to-acct"
                  value={probePayload.to_account_raw}
                  onChange={(e) => setProbePayload({ ...probePayload, to_account_raw: e.target.value })}
                />
              </div>
              <div>
                <label htmlFor="probe-amount" className="block mb-1.5 text-[13px] font-medium text-[var(--text-secondary)]">Amount Paid</label>
                <Input
                  id="probe-amount"
                  type="number"
                  min={0.01}
                  step="any"
                  value={probePayload.amount_paid === 0 ? "" : probePayload.amount_paid}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (raw === "") {
                      setProbePayload({ ...probePayload, amount_paid: 0, amount_received: 0 });
                      return;
                    }
                    const parsed = Number(raw);
                    if (Number.isFinite(parsed) && parsed >= 0) {
                      setProbePayload({ ...probePayload, amount_paid: parsed, amount_received: parsed });
                    }
                  }}
                />
              </div>
              <div>
                <label htmlFor="probe-channel" className="block mb-1.5 text-[13px] font-medium text-[var(--text-secondary)]">Channel</label>
                <select
                  id="probe-channel"
                  value={probePayload.payment_format}
                  onChange={(e) => setProbePayload({ ...probePayload, payment_format: e.target.value })}
                  className="h-11 w-full rounded-[8px] border border-[var(--border-interactive)] bg-[var(--bg-elevated)] px-3.5 text-[15px] text-[var(--text-primary)]"
                >
                  {["Wire", "ACH", "Cheque", "Credit Card", "Cash", "Bitcoin", "Reinvestment"].map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-[14px] text-[var(--text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={probePayload.persist_simulated}
                  onChange={(e) => setProbePayload({ ...probePayload, persist_simulated: e.target.checked })}
                />
                Persist as simulated transaction
              </label>
              <Button
                variant="primary"
                size="sm"
                loading={liveProbeMutation.isPending}
                onClick={() => {
                  if (!probePayload.amount_paid || probePayload.amount_paid <= 0) {
                    pushToast({ title: "Enter a positive amount", description: "Amount paid must be greater than zero.", tone: "warning" });
                    return;
                  }
                  liveProbeMutation.mutate();
                }}
              >
                Score Now
              </Button>
            </div>
            {probeResult && (
              <div className="mt-4 rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-elevated)] p-3.5 space-y-2 text-[14px]">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[13px] text-[var(--text-muted)]">
                    Model: {String(probeResult.version_tag)}
                  </span>
                  <RiskIndicator
                    score={(probeResult.prediction as { composite_risk_score?: number })?.composite_risk_score}
                  />
                </div>
                <p className="font-mono text-[13px] text-[var(--text-secondary)]">
                  Anomaly Score:{" "}
                  {Number((probeResult.prediction as { raw_anomaly_score?: number })?.raw_anomaly_score ?? 0).toFixed(4)} |
                  Latency:{" "}
                  {Number((probeResult.prediction as { inference_latency_ms?: number })?.inference_latency_ms ?? 0).toFixed(2)} ms
                </p>
              </div>
            )}
          </DialogContent>
          </Dialog>
        </div>
      }
    >
      {/* Unified Replay Status Banner linking to dedicated Transaction Replay workspace */}
      <HistoricalReplayController
        variant="banner"
        suggestedStartRow={txQuery.data?.items?.[txQuery.data.items.length - 1]?.source_row_index ?? 0}
      />

      {/* Server-Side Filter Bar & Financial Ledger */}
      <SurfacePanel>
        <PanelHeader>
          <div className="flex flex-wrap items-center gap-3">
            <PanelTitle>
              Monitored Transaction Feed ({(txQuery.data?.total ?? 0).toLocaleString()} matching)
            </PanelTitle>
            <RefreshIndicator
              active={txQuery.isFetching && !txQuery.isLoading}
              label="Updating feed..."
            />
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
              <SearchInput
                value={search}
                loading={txQuery.isFetching && Boolean(search.trim())}
                onClear={() => {
                  setSearch("");
                  setPage(1);
                }}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search accounts..."
                className="w-64"
              />
              <select
                aria-label="Filter by payment format"
                value={paymentFormat}
                onChange={(e) => {
                  setPaymentFormat(e.target.value);
                  setPage(1);
                }}
                className="h-11 rounded-[8px] border border-[var(--border-interactive)] bg-[var(--bg-secondary)] px-3.5 text-[15px] text-[var(--text-primary)]"
              >
                <option value="">All Channels</option>
                {["ACH", "Wire", "Cheque", "Credit Card", "Cash", "Bitcoin", "Reinvestment"].map((f) => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>
              <select
                aria-label="Minimum risk score"
                value={minRisk}
                onChange={(e) => {
                  setMinRisk(Number(e.target.value));
                  setPage(1);
                }}
                className="h-11 rounded-[8px] border border-[var(--border-interactive)] bg-[var(--bg-secondary)] px-3.5 text-[15px] text-[var(--text-primary)]"
              >
                <option value={0}>All Risk Scores</option>
                <option value={40}>Risk ≥ 40 (Watchlist+)</option>
                <option value={70}>Risk ≥ 70 (High+)</option>
                <option value={85}>Risk ≥ 85 (Critical)</option>
              </select>
              <label className="inline-flex h-11 items-center gap-2.5 rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-secondary)] px-3.5 text-[14px] text-[var(--text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={flaggedOnly}
                  onChange={(e) => {
                    setFlaggedOnly(e.target.checked);
                    setPage(1);
                  }}
                />
                Flagged Only
              </label>
            </div>
        </PanelHeader>
        <PanelBody className="space-y-3">
          {txQuery.isLoading && !txQuery.data ? (
            <SkeletonTable rows={8} columns={7} />
          ) : txQuery.isError && !txQuery.data ? (
            <ErrorState
              title="Transaction query failed"
              message={txQuery.error instanceof Error ? txQuery.error.message : "Failed"}
              onRetry={() => void txQuery.refetch()}
            />
          ) : (txQuery.data?.items.length ?? 0) === 0 ? (
            <EmptyState
              icon={Activity}
              title="No matching transactions"
              description="Adjust your search or risk filters to inspect operational transactions."
            />
          ) : (
            <>
              <DataTableFoundation
                data={txQuery.data?.items ?? []}
                columns={columns}
                pageSize={25}
                hidePagination
                caption="Server-paginated financial transactions with anomaly risk scoring"
              />
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span className="font-mono tabular-nums">
                  Server Page {page} | {txQuery.data?.total.toLocaleString()} total rows
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!txQuery.data?.has_next}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </PanelBody>
      </SurfacePanel>

      {/* Transaction Detail Inspection Drawer */}
      <Dialog open={Boolean(selectedTxId)} onOpenChange={(open) => !open && setSelectedTxId(null)}>
        <DrawerContent
          side="right"
          className="max-w-3xl"
          title="Transaction Anomaly & Explainable AI Inspection"
          description="Model prediction telemetry, score semantics, and 3-layer mathematical explainability."
        >
          {txDetailQuery.isLoading ? (
            <div className="space-y-4">
              <SkeletonCard lines={3} showAction={false} />
              <SkeletonTable rows={4} columns={3} />
            </div>
          ) : !txDetail ? (
            <EmptyState icon={Activity} title="Transaction details unavailable" description="Select a valid transaction row." />
          ) : (
            <div className="space-y-4 text-[14px] pb-6">
              <div className="rounded-[8px] border border-[var(--border-primary)] bg-[var(--bg-elevated)] p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[13px] text-[var(--text-muted)]">
                    Ext ID: {String(txDetail.tx_external_id)}
                  </span>
                  <RiskIndicator score={Number(txDetail.composite_risk_score ?? 0)} />
                </div>
                <p className="font-mono text-[14px] text-[var(--text-primary)]">
                  {String(txDetail.canonical_from)} &rarr; {String(txDetail.canonical_to)}
                </p>
                <div className="grid grid-cols-2 gap-2 pt-1 text-[13px] text-[var(--text-secondary)]">
                  <div>Raw Anomaly Score: <span className="font-mono text-[var(--text-primary)]">{Number(txDetail.raw_anomaly_score ?? 0).toFixed(5)}</span></div>
                  <div>Channel: <span className="font-mono text-[var(--text-primary)]">{String(txDetail.payment_format)}</span></div>
                  <div>USD Normalized: <span className="font-mono text-[var(--text-primary)]">${Number(txDetail.amount_paid_usd ?? 0).toLocaleString()}</span></div>
                  <div>Calibrated Prob: <span className="font-mono text-[var(--text-muted)]">N/A (Unsupervised)</span></div>
                </div>
              </div>

              {selectedTxId && <ExplainabilityWorkbench transactionId={selectedTxId} compact />}

              <div className="flex flex-wrap gap-2.5 pt-2">
                <Link
                  href={`/accounts?search=${encodeURIComponent(String(txDetail.canonical_from))}`}
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  Inspect Sender Account
                </Link>
                {selectedTxId && (
                  <Link
                    href={`/explainability?tx=${encodeURIComponent(selectedTxId)}`}
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    Open in Explainable AI
                  </Link>
                )}
                <Link
                  href={`/graph?seed=${encodeURIComponent(String(txDetail.from_account_id))}`}
                  className={buttonVariants({ variant: "primary", size: "sm" })}
                >
                  Open in Graph Workspace
                </Link>
              </div>
            </div>
          )}
        </DrawerContent>
      </Dialog>
    </CommandCenterShell>
  );
}

export default function TransactionMonitorPage() {
  return (
    <Suspense fallback={<PageLoader message="Loading Transaction Monitor..." />}>
      <TransactionMonitorContent />
    </Suspense>
  );
}
