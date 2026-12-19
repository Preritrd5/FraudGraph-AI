"use client";

import React from "react";
import Link from "next/link";
import { Moon, ShieldCheck, Sun } from "lucide-react";
import { motion } from "motion/react";
import { FraudGraphLogo } from "@/components/layout/FraudGraphLogo";
import { useTheme } from "@/components/providers/AppProviders";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";

export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="min-h-screen flex flex-col lg:grid lg:grid-cols-[46%_54%] bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Left Institutional Command Briefing Pane */}
      <aside className="hidden lg:flex flex-col justify-between border-r border-[var(--border-primary)] bg-[var(--bg-secondary)] text-[var(--text-primary)] p-8 xl:p-10">
        <div className="flex items-center justify-between gap-3">
          <Link href="/" aria-label="Return to FraudGraph AI Home">
            <FraudGraphLogo />
          </Link>
          <Button
            variant="outline"
            size="sm"
            data-testid="auth-theme-toggle"
            onClick={toggleTheme}
            aria-label={`Switch to ${
              theme === "obsidian" ? "Soft Grey & Violet light" : "Charcoal & Amber dark"
            } theme`}
          >
            {theme === "obsidian" ? (
              <Sun className="h-3.5 w-3.5" />
            ) : (
              <Moon className="h-3.5 w-3.5" />
            )}
            <span>{theme === "obsidian" ? "Light" : "Dark"}</span>
          </Button>
        </div>

        <div className="space-y-5 max-w-[420px]">
          <Badge tone="accent">Supabase Auth + Row Level Security</Badge>
          <h1 className="font-heading text-[28px] xl:text-[32px] font-bold tracking-[-0.02em] leading-[1.2] text-[var(--text-primary)]">
            Explainable Financial Fraud &amp; Graph Intelligence
          </h1>
          <p className="text-[15px] leading-relaxed text-[var(--text-secondary)]">
            Access persistent investigation cases, dataset manifests, One-Class
            SVM scoring telemetry, and synchronized 2D/3D network workspaces
            protected by server-verified JWTs and PostgreSQL Row Level Security.
          </p>

          <div className="rounded-[12px] border border-[var(--border-primary)] bg-[var(--bg-surface)] p-4 space-y-2 text-[14px]">
            <div className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
              <ShieldCheck className="h-4 w-4 text-[var(--status-positive)]" />
              <span>Investigative Decision Support Boundary</span>
            </div>
            <p className="text-[var(--text-secondary)] leading-relaxed">
              Suspicious activity scores are analytical indicators requiring
              human verification—not automated proof of criminal activity.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[var(--text-muted)] font-mono">
          <span>FraudGraph AI</span>
          <span>Scikit-learn One-Class SVM + Supabase</span>
        </div>
      </aside>

      {/* Right Authentication Form Surface */}
      <main className="flex flex-col items-center justify-center p-4 sm:p-8 lg:p-12">
        <div className="mb-4 flex w-full max-w-[440px] items-center justify-between lg:hidden">
          <Link href="/" aria-label="Return to FraudGraph AI Home">
            <FraudGraphLogo />
          </Link>
          <Button
            variant="outline"
            size="sm"
            onClick={toggleTheme}
            aria-label={`Switch to ${
              theme === "obsidian" ? "Soft Grey & Violet light" : "Charcoal & Amber dark"
            } theme`}
          >
            {theme === "obsidian" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            <span>{theme === "obsidian" ? "Light" : "Dark"}</span>
          </Button>
        </div>
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="w-full max-w-[440px] rounded-[12px] border border-[var(--border-primary)] bg-[var(--bg-surface)] p-6 space-y-5"
        >
          <div className="space-y-1 border-b border-[var(--border-subtle)] pb-4">
            <h2 className="font-heading text-[20px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
              {title}
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">{subtitle}</p>
          </div>
          {children}
        </motion.div>
      </main>
    </div>
  );
}
