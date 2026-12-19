"use client";

import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Database,
  Palette,
  Radio,
  Save,
  SlidersHorizontal,
  UserCheck,
} from "lucide-react";
import { CommandCenterShell } from "@/components/layout/CommandCenterShell";
import { useTheme } from "@/components/providers/AppProviders";
import { backendApi } from "@/lib/api/client";
import { usePlatformRealtime } from "@/hooks/usePlatformRealtime";
import {
  PanelBody,
  PanelHeader,
  PanelTitle,
  SurfacePanel,
} from "@/components/ui/SurfacePanel";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import {
  RadioGroupField,
  SelectField,
  SwitchField,
} from "@/components/ui/RadixControls";
import { EmptyState, ErrorState, useToast } from "@/components/ui/FeedbackStates";
import { SkeletonForm, SkeletonList } from "@/components/shared/loading";

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const { user, setTheme, setReducedMotion } = useTheme();

  const [displayNameDraft, setDisplayNameDraft] = useState<string | null>(null);
  const [prefThemeDraft, setPrefThemeDraft] = useState<"obsidian" | "arctic" | null>(null);
  const [prefMotionDraft, setPrefMotionDraft] = useState<boolean | null>(null);
  const [prefGraphModeDraft, setPrefGraphModeDraft] = useState<"2d" | "3d" | null>(null);
  const [prefNodeCapDraft, setPrefNodeCapDraft] = useState<string | null>(null);

  const profileQuery = useQuery({
    queryKey: ["user-profile"],
    queryFn: () => backendApi.getProfile(),
    enabled: Boolean(user),
  });

  const prefsQuery = useQuery({
    queryKey: ["user-preferences"],
    queryFn: () => backendApi.getPreferences(),
    enabled: Boolean(user),
  });

  const datasetsQuery = useQuery({
    queryKey: ["datasets-list"],
    queryFn: () => backendApi.listDatasets(),
    enabled: Boolean(user),
  });

  const jobsQuery = useQuery({
    queryKey: ["jobs-list"],
    queryFn: () => backendApi.listJobs(),
    enabled: Boolean(user),
  });

  const displayName =
    displayNameDraft ??
    (profileQuery.data?.display_name?.trim() ||
      (user?.user_metadata?.display_name as string | undefined) ||
      (user?.user_metadata?.full_name as string | undefined) ||
      "");
  const prefTheme = prefThemeDraft ?? prefsQuery.data?.theme ?? "obsidian";
  const prefMotion = prefMotionDraft ?? prefsQuery.data?.reduced_motion ?? false;
  const prefGraphMode =
    prefGraphModeDraft ?? prefsQuery.data?.default_graph_mode ?? "3d";
  const prefNodeCap =
    prefNodeCapDraft ?? String(prefsQuery.data?.graph_node_cap ?? 300);

  const realtime = usePlatformRealtime(Boolean(user), user?.id ?? null);

  useEffect(() => {
    if (realtime.eventCount > 0) {
      void queryClient.invalidateQueries({ queryKey: ["jobs-list"] });
    }
  }, [realtime.eventCount, queryClient]);

  const saveProfileMutation = useMutation({
    mutationFn: () => backendApi.updateProfile(displayName.trim()),
    onSuccess: (updated) => {
      queryClient.setQueryData(["user-profile"], updated);
      queryClient.setQueryData(["user-profile", user?.id], updated);
      setDisplayNameDraft(null);
      pushToast({
        tone: "success",
        title: "Profile Saved",
        description: "Updated your account profile in PostgreSQL.",
      });
    },
    onError: (err) => {
      pushToast({
        tone: "error",
        title: "Profile Update Failed",
        description: err instanceof Error ? err.message : "Backend unavailable.",
      });
    },
  });

  const savePrefsMutation = useMutation({
    mutationFn: () =>
      backendApi.updatePreferences({
        theme: prefTheme,
        reduced_motion: prefMotion,
        default_graph_mode: prefGraphMode,
        graph_node_cap: Number(prefNodeCap),
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(["user-preferences"], updated);
      setPrefThemeDraft(null);
      setPrefMotionDraft(null);
      setPrefGraphModeDraft(null);
      setPrefNodeCapDraft(null);
      setTheme(updated.theme);
      setReducedMotion(updated.reduced_motion);
      pushToast({
        tone: "success",
        title: "Preferences Persisted",
        description: "Saved appearance, accessibility, and workspace settings.",
      });
    },
    onError: (err) => {
      pushToast({
        tone: "error",
        title: "Preference Update Failed",
        description: err instanceof Error ? err.message : "Backend unavailable.",
      });
    },
  });

  return (
    <CommandCenterShell
      pageTitle="Profile & Settings"
      subtitle="Manage your investigator identity, theme appearance, accessibility, and workspace preferences."
      breadcrumbs={[
        { label: "Workspace", href: "/dashboard" },
        { label: "Profile & Settings" },
      ]}
    >
      {(profileQuery.isError || prefsQuery.isError) && (
        <ErrorState
          title="Unable to load profile settings"
          message="Verify that the backend service is running and reachable."
          onRetry={() => {
            void profileQuery.refetch();
            void prefsQuery.refetch();
          }}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Category 1: Account */}
        <SurfacePanel id="account" className="lg:col-span-6">
          <PanelHeader>
            <PanelTitle className="flex items-center gap-2">
              <UserCheck className="h-[18px] w-[18px] text-[var(--accent-primary-text)]" aria-hidden="true" />
              Account
            </PanelTitle>
            <Badge tone="positive">Authenticated</Badge>
          </PanelHeader>
          <PanelBody className="space-y-5">
            {profileQuery.isLoading ? (
              <SkeletonForm fields={2} />
            ) : (
              <>
                <Input
                  label="Email Address"
                  value={profileQuery.data?.email ?? user?.email ?? ""}
                  disabled
                  helperText="Primary account login identity."
                />
                <Input
                  label="Display Name"
                  value={displayName}
                  onChange={(e) => setDisplayNameDraft(e.target.value)}
                  placeholder="Enter your name"
                />
                <div className="flex items-center justify-end pt-1">
                  <Button
                    size="md"
                    loading={saveProfileMutation.isPending}
                    onClick={() => {
                      if (!displayName.trim()) {
                        pushToast({
                          tone: "warning",
                          title: "Display Name Required",
                          description: "Enter a non-empty investigator display name before saving.",
                        });
                        return;
                      }
                      saveProfileMutation.mutate();
                    }}
                  >
                    {!saveProfileMutation.isPending && <Save className="h-4 w-4" />}
                    {saveProfileMutation.isPending ? "Saving..." : "Save Profile"}
                  </Button>
                </div>
              </>
            )}
          </PanelBody>
        </SurfacePanel>

        {/* Category 2, 3, 4: Appearance, Accessibility & Preferences */}
        <SurfacePanel id="appearance" className="lg:col-span-6">
          <PanelHeader>
            <PanelTitle className="flex items-center gap-2">
              <Palette className="h-[18px] w-[18px] text-[var(--accent-primary-text)]" aria-hidden="true" />
              Appearance, Accessibility &amp; Preferences
            </PanelTitle>
          </PanelHeader>
          <PanelBody className="space-y-6">
            {prefsQuery.isLoading ? (
              <SkeletonForm fields={3} />
            ) : (
              <>
                {/* Appearance */}
                <div className="space-y-2.5">
                  <p className="text-[14px] font-medium text-[var(--text-primary)]">
                    Interface Theme
                  </p>
                  <RadioGroupField
                    ariaLabel="Interface Theme"
                    value={prefTheme}
                    onValueChange={(v) =>
                      setPrefThemeDraft(v === "arctic" ? "arctic" : "obsidian")
                    }
                    options={[
                      { value: "obsidian", label: "Charcoal & Amber (Dark)" },
                      { value: "arctic", label: "Soft Grey & Violet (Light)" },
                    ]}
                  />
                </div>

                {/* Accessibility */}
                <div id="accessibility" className="border-t border-[var(--border-subtle)] pt-4 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <SlidersHorizontal className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                    <p className="text-[14px] font-medium text-[var(--text-primary)]">
                      Accessibility
                    </p>
                  </div>
                  <SwitchField
                    label="Reduced Motion (minimize UI and graph animations)"
                    checked={prefMotion}
                    onCheckedChange={(val) => {
                      setPrefMotionDraft(val);
                      setReducedMotion(val);
                    }}
                  />
                </div>

                {/* Workspace Preferences */}
                <div id="preferences" className="border-t border-[var(--border-subtle)] pt-4 space-y-4">
                  <div className="space-y-2">
                    <p className="text-[14px] font-medium text-[var(--text-primary)]">
                      Default Graph Mode
                    </p>
                    <RadioGroupField
                      ariaLabel="Default Graph Mode"
                      value={prefGraphMode}
                      onValueChange={(v) =>
                        setPrefGraphModeDraft(v === "2d" ? "2d" : "3d")
                      }
                      options={[
                        { value: "3d", label: "3D Network Graph" },
                        { value: "2d", label: "2D Precision Graph" },
                      ]}
                    />
                  </div>

                  <div className="space-y-2">
                    <p className="text-[14px] font-medium text-[var(--text-primary)]">
                      Graph Node Render Cap
                    </p>
                    <SelectField
                      ariaLabel="Graph node render cap"
                      value={prefNodeCap}
                      onValueChange={setPrefNodeCapDraft}
                      options={[
                        { value: "150", label: "150 nodes (Low GPU)" },
                        { value: "300", label: "300 nodes (Balanced Default)" },
                        { value: "500", label: "500 nodes (High Detail)" },
                        { value: "1000", label: "1,000 nodes (Workstation)" },
                      ]}
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <Button
                    size="md"
                    loading={savePrefsMutation.isPending}
                    onClick={() => savePrefsMutation.mutate()}
                  >
                    {!savePrefsMutation.isPending && <Save className="h-4 w-4" />}
                    {savePrefsMutation.isPending ? "Saving..." : "Save Preferences"}
                  </Button>
                </div>
              </>
            )}
          </PanelBody>
        </SurfacePanel>
      </div>

      {/* Datasets & Background Jobs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <SurfacePanel className="lg:col-span-6">
          <PanelHeader>
            <PanelTitle className="flex items-center gap-2">
              <Database className="h-[18px] w-[18px] text-[var(--accent-secondary-text)]" aria-hidden="true" />
              Registered Datasets
            </PanelTitle>
            <Badge tone="neutral">{datasetsQuery.data?.total ?? 0} total</Badge>
          </PanelHeader>
          <PanelBody>
            {datasetsQuery.isLoading ? (
              <SkeletonList items={2} />
            ) : !datasetsQuery.data || datasetsQuery.data.items.length === 0 ? (
              <EmptyState
                title="No datasets registered yet"
                description="Ingested datasets and validation summaries appear here."
              />
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)] text-[14px]">
                {datasetsQuery.data.items.map((ds) => (
                  <li key={ds.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-medium text-[var(--text-primary)]">{ds.name}</p>
                      <p className="text-[13px] text-[var(--text-muted)]">
                        {ds.source_type} · {ds.processing_status}
                      </p>
                    </div>
                    <Badge tone="positive">{ds.validation_status}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </PanelBody>
        </SurfacePanel>

        <SurfacePanel className="lg:col-span-6">
          <PanelHeader>
            <PanelTitle className="flex items-center gap-2">
              <Radio className="h-[18px] w-[18px] text-[var(--accent-primary-text)]" aria-hidden="true" />
              Realtime &amp; Background Jobs
            </PanelTitle>
            <Badge
              tone={
                realtime.status === "subscribed"
                  ? "positive"
                  : realtime.status === "error"
                  ? "critical"
                  : "warning"
              }
            >
              {realtime.status === "subscribed" ? "Realtime Connected" : `Realtime: ${realtime.status}`}
            </Badge>
          </PanelHeader>
          <PanelBody className="space-y-3">
            <p className="text-[14px] text-[var(--text-secondary)]">
              Live database updates observed in this session:{" "}
              <span className="font-mono text-[var(--text-primary)]">{realtime.eventCount}</span>
            </p>
            {jobsQuery.isLoading ? (
              <SkeletonList items={2} />
            ) : !jobsQuery.data || jobsQuery.data.length === 0 ? (
              <EmptyState
                title="No background jobs queued"
                description="Triggered model experiments and replay jobs stream here."
              />
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)] text-[14px]">
                {jobsQuery.data.map((job) => (
                  <li key={job.id} className="py-2.5 flex items-center justify-between gap-2">
                    <span className="font-mono text-[var(--text-primary)]">
                      {job.job_type}
                    </span>
                    <Badge tone="neutral">{job.status}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </PanelBody>
        </SurfacePanel>
      </div>
    </CommandCenterShell>
  );
}
