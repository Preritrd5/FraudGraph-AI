"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { motion } from "motion/react";
import { useTheme } from "@/components/providers/AppProviders";
import { HeroNetworkVisualization } from "@/components/landing/HeroNetworkVisualization";
import { buttonVariants } from "@/components/ui/Button";

export function HeroSection() {
  const { user, authLoading } = useTheme();
  const isAuthenticated = !authLoading && Boolean(user);

  return (
    <section
      aria-labelledby="hero-headline"
      className="pt-8 pb-16 sm:pt-12 sm:pb-20 lg:pt-14 lg:pb-24"
    >
      <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-10 xl:px-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Column: Value Proposition & Primary Actions */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="lg:col-span-6 space-y-6"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-primary)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-[12px] font-semibold uppercase tracking-[0.07em] text-[var(--accent-primary-text)]">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full bg-[var(--accent-primary)]"
              />
              AI-Powered Financial Intelligence
            </div>

            <h1
              id="hero-headline"
              className="font-heading text-[38px] sm:text-[52px] lg:text-[60px] xl:text-[68px] font-bold tracking-[-0.03em] leading-[1.06] text-[var(--text-primary)]"
            >
              <span className="block">Detect anomalies.</span>
              <span className="block">Uncover networks.</span>
              <span className="block text-[var(--accent-primary-text)]">
                Investigate smarter.
              </span>
            </h1>

            <p className="max-w-[540px] text-[17px] sm:text-[19px] leading-[1.6] text-[var(--text-secondary)]">
              FraudGraph AI combines machine learning, graph-based financial
              analysis and explainable intelligence to identify suspicious
              transaction patterns and support evidence-driven investigations.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <Link
                href={isAuthenticated ? "/dashboard" : "/register"}
                className={buttonVariants({
                  variant: "primary",
                  size: "lg",
                  className: "h-12 min-h-[48px] px-6 text-[16px]",
                })}
              >
                <span>{isAuthenticated ? "Open Dashboard" : "Get Started"}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>

              <a
                href="#features"
                className={buttonVariants({
                  variant: "outline",
                  size: "lg",
                  className: "h-12 min-h-[48px] px-6 text-[16px]",
                })}
              >
                Explore Features
              </a>
            </div>
          </motion.div>

          {/* Right Column: Interactive Financial Network Illustration */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.08 }}
            className="lg:col-span-6"
          >
            <HeroNetworkVisualization />
          </motion.div>
        </div>
      </div>
    </section>
  );
}
