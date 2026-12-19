"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown } from "lucide-react";
import { FraudGraphLogo } from "@/components/layout/FraudGraphLogo";
import { useTheme } from "@/components/providers/AppProviders";
import { buttonVariants } from "@/components/ui/Button";
import { LANDING_FAQS, USE_CASES } from "@/components/landing/landingData";

export function UseCasesSection() {
  return (
    <section
      aria-labelledby="use-cases-heading"
      className="py-16 sm:py-20 lg:py-24 border-t border-[var(--border-subtle)]"
    >
      <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-10 xl:px-12 space-y-10">
        <div className="max-w-[720px] space-y-4">
          <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-primary-text)]">
            Analytical Applications
          </p>
          <h2
            id="use-cases-heading"
            className="font-heading text-[30px] sm:text-[38px] lg:text-[42px] font-bold tracking-[-0.025em] leading-[1.15] text-[var(--text-primary)]"
          >
            Designed for analytical clarity and research rigor.
          </h2>
          <p className="text-[16px] sm:text-[18px] leading-[1.6] text-[var(--text-secondary)]">
            Intended workflows spanning transaction triage, structural network
            exploration, case documentation, and unsupervised ML benchmarking.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {USE_CASES.map((uc) => (
            <div
              key={uc.title}
              className="rounded-[16px] border border-[var(--border-primary)] bg-[var(--bg-surface)] p-6 space-y-2.5"
            >
              <h3 className="font-heading text-[20px] font-semibold text-[var(--text-primary)]">
                {uc.title}
              </h3>
              <p className="text-[15px] leading-[1.6] text-[var(--text-secondary)]">
                {uc.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function AboutSection() {
  return (
    <section
      id="about"
      aria-labelledby="about-heading"
      className="scroll-mt-24 py-16 sm:py-20 lg:py-24 border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)]"
    >
      <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-10 xl:px-12">
        <div className="rounded-[16px] border border-[var(--border-primary)] bg-[var(--bg-surface)] p-7 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-4">
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-primary-text)]">
              About FraudGraph AI
            </p>
            <h2
              id="about-heading"
              className="font-heading text-[28px] sm:text-[34px] font-bold tracking-[-0.02em] leading-[1.2] text-[var(--text-primary)]"
            >
              FraudGraph AI — An Explainable Financial Fraud Detection and Graph-Based Investigation Platform.
            </h2>
            <p className="text-[16px] leading-[1.65] text-[var(--text-secondary)]">
              Developed for Data Mining Tools and Techniques research centered on
              One-Class Classification using Scikit-learn One-Class SVM,
              FraudGraph AI demonstrates how unsupervised anomaly detection,
              causal graph analytics and evidence-driven case management work
              together in a production-structured full-stack web application.
            </p>
          </div>

          <dl className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-secondary)] p-5 text-[14px]">
            <div>
              <dt className="text-[12px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                Selected Topic &amp; Core Algorithm
              </dt>
              <dd className="mt-1 font-medium text-[var(--text-primary)]">
                One-Class Classification · Scikit-learn One-Class SVM
              </dd>
            </div>
            <div>
              <dt className="text-[12px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                Reference Benchmark Algorithms
              </dt>
              <dd className="mt-1 font-medium text-[var(--text-primary)]">
                Isolation Forest &amp; Local Outlier Factor
              </dd>
            </div>
            <div>
              <dt className="text-[12px] font-semibold uppercase tracking-[0.05em] text-[var(--text-muted)]">
                Epistemic Principle
              </dt>
              <dd className="mt-1 text-[var(--text-secondary)]">
                Anomaly flags represent statistical review indicators—not automated proof of criminal conduct.
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}

export function FAQSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section
      aria-labelledby="faq-heading"
      className="py-16 sm:py-20 lg:py-24 border-t border-[var(--border-subtle)]"
    >
      <div className="mx-auto max-w-[960px] px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="space-y-3 text-center">
          <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-primary-text)]">
            Questions &amp; Scope
          </p>
          <h2
            id="faq-heading"
            className="font-heading text-[30px] sm:text-[38px] font-bold tracking-[-0.025em] leading-[1.15] text-[var(--text-primary)]"
          >
            Frequently asked questions.
          </h2>
        </div>

        <div className="space-y-3">
          {LANDING_FAQS.map((item, idx) => {
            const isOpen = openIndex === idx;
            const panelId = `faq-panel-${idx}`;
            const buttonId = `faq-trigger-${idx}`;
            return (
              <div
                key={item.question}
                className="rounded-[12px] border border-[var(--border-primary)] bg-[var(--bg-surface)] overflow-hidden"
              >
                <h3>
                  <button
                    id={buttonId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setOpenIndex(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left text-[16px] font-semibold text-[var(--text-primary)] hover:bg-[var(--nav-hover-bg)] transition-colors cursor-pointer"
                  >
                    <span>{item.question}</span>
                    <ChevronDown
                      className={`h-5 w-5 shrink-0 text-[var(--text-muted)] transition-transform ${
                        isOpen ? "rotate-180" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                </h3>
                {isOpen && (
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={buttonId}
                    className="border-t border-[var(--border-subtle)] px-5 py-4 text-[15px] leading-[1.6] text-[var(--text-secondary)]"
                  >
                    {item.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function FinalCTASection() {
  const { user, authLoading } = useTheme();
  const isAuthenticated = !authLoading && Boolean(user);

  return (
    <section
      aria-labelledby="cta-heading"
      className="py-16 sm:py-20 lg:py-24 border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)]"
    >
      <div className="mx-auto max-w-[1120px] px-4 sm:px-6 lg:px-10">
        <div className="rounded-[16px] border border-[var(--accent-primary)]/35 bg-[var(--bg-surface)] px-6 py-10 sm:px-12 sm:py-14 text-center space-y-6">
          <h2
            id="cta-heading"
            className="font-heading text-[30px] sm:text-[40px] font-bold tracking-[-0.025em] leading-[1.15] text-[var(--text-primary)]"
          >
            Explore financial intelligence with FraudGraph AI.
          </h2>
          <p className="mx-auto max-w-[620px] text-[16px] sm:text-[18px] leading-[1.6] text-[var(--text-secondary)]">
            Discover suspicious patterns, understand connected account
            relationships and support investigations with explainable machine learning.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3.5 pt-2">
            {isAuthenticated ? (
              <Link
                href="/dashboard"
                className={buttonVariants({
                  variant: "primary",
                  size: "lg",
                  className: "h-12 min-h-[48px] px-7 text-[16px]",
                })}
              >
                <span>Open Dashboard</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link
                  href="/register"
                  className={buttonVariants({
                    variant: "primary",
                    size: "lg",
                    className: "h-12 min-h-[48px] px-7 text-[16px]",
                  })}
                >
                  <span>Get Started</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/login"
                  className={buttonVariants({
                    variant: "outline",
                    size: "lg",
                    className: "h-12 min-h-[48px] px-7 text-[16px]",
                  })}
                >
                  Sign In
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export function LandingFooter() {
  const { user, authLoading } = useTheme();
  const isAuthenticated = !authLoading && Boolean(user);

  return (
    <footer className="border-t border-[var(--border-primary)] bg-[var(--bg-surface)] py-12">
      <div className="mx-auto max-w-[1360px] px-4 sm:px-6 lg:px-10 xl:px-12 space-y-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
          <div className="md:col-span-5 space-y-3">
            <FraudGraphLogo />
            <p className="max-w-[380px] text-[14px] leading-[1.6] text-[var(--text-secondary)]">
              Explainable Financial Fraud Detection and Graph-Based Investigation
              Platform built with Scikit-learn One-Class SVM, NetworkX and Supabase.
            </p>
          </div>

          <div className="md:col-span-3 space-y-2.5 text-[14px]">
            <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Platform
            </p>
            <ul className="space-y-2 text-[var(--text-secondary)]">
              <li>
                <a href="#features" className="hover:text-[var(--text-primary)]">
                  Features
                </a>
              </li>
              <li>
                <a href="#how-it-works" className="hover:text-[var(--text-primary)]">
                  How It Works
                </a>
              </li>
              <li>
                <a href="#technology" className="hover:text-[var(--text-primary)]">
                  Technology
                </a>
              </li>
              <li>
                <a href="#about" className="hover:text-[var(--text-primary)]">
                  About
                </a>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-2.5 text-[14px]">
            <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
              Access
            </p>
            <ul className="space-y-2 text-[var(--text-secondary)]">
              <li>
                <Link href="/login" className="hover:text-[var(--text-primary)]">
                  Sign In
                </Link>
              </li>
              <li>
                <Link href="/register" className="hover:text-[var(--text-primary)]">
                  Create Account
                </Link>
              </li>
              {isAuthenticated && (
                <li>
                  <Link href="/dashboard" className="hover:text-[var(--text-primary)]">
                    Dashboard
                  </Link>
                </li>
              )}
            </ul>
          </div>
        </div>

        <div className="border-t border-[var(--border-subtle)] pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[13px] text-[var(--text-muted)]">
          <p>
            FraudGraph AI · Academic &amp; Competition Research Platform (Pre-Production Demonstration).
          </p>
          <p>
            Public Terms &amp; Privacy notices are pending deployment finalization.
          </p>
        </div>
      </div>
    </footer>
  );
}
