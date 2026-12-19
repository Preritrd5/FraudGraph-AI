import React from "react";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { HeroSection } from "@/components/landing/HeroSection";
import {
  CapabilityHighlights,
  CoreFeaturesSection,
  ProductIntroduction,
} from "@/components/landing/CoreShowcaseSections";
import { ProductShowcase } from "@/components/landing/ProductShowcase";
import {
  ResearchSection,
  TechnologySection,
  WorkflowSection,
} from "@/components/landing/ArchitectureAndResearchSections";
import {
  AboutSection,
  FAQSection,
  FinalCTASection,
  LandingFooter,
  UseCasesSection,
} from "@/components/landing/AboutFaqAndFooter";

export default function PublicLandingPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-app)] text-[var(--text-primary)]">
      <a
        href="#landing-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-[8px] focus:bg-[var(--accent-primary)] focus:px-3.5 focus:py-2 text-[14px] focus:font-semibold focus:text-[var(--accent-primary-fg)]"
      >
        Skip to main content
      </a>

      {/* 1. Public Navigation Bar */}
      <LandingHeader />

      <main id="landing-main" className="flex-1">
        {/* 2. Hero & Interactive Graph Illustration */}
        <HeroSection />

        {/* 3. Platform Capability Highlights */}
        <CapabilityHighlights />

        {/* 4. Product Introduction */}
        <ProductIntroduction />

        {/* 5. Complete 12-Module Core Feature Showcase */}
        <CoreFeaturesSection />

        {/* 6. Interactive Product Showcase Tabs */}
        <ProductShowcase />

        {/* 7. How It Works (6 Analytical Stages) */}
        <WorkflowSection />

        {/* 8. Technology & System Architecture */}
        <TechnologySection />

        {/* 9. Research & Held-Out Model Evaluation */}
        <ResearchSection />

        {/* 10. Practical Use Cases */}
        <UseCasesSection />

        {/* 11. About FraudGraph AI */}
        <AboutSection />

        {/* 12. Frequently Asked Questions */}
        <FAQSection />

        {/* 13. Final Call-to-Action */}
        <FinalCTASection />
      </main>

      {/* Professional Minimal Footer */}
      <LandingFooter />
    </div>
  );
}
