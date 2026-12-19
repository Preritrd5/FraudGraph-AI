"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Menu, Moon, Sun, X } from "lucide-react";
import { FraudGraphLogo } from "@/components/layout/FraudGraphLogo";
import { useTheme } from "@/components/providers/AppProviders";
import { buttonVariants } from "@/components/ui/Button";
import { cn } from "@/lib/utils";

const HEADER_LINKS = [
  { id: "features", label: "Features", href: "#features" },
  { id: "how-it-works", label: "How It Works", href: "#how-it-works" },
  { id: "technology", label: "Technology", href: "#technology" },
  { id: "about", label: "About", href: "#about" },
] as const;

export function LandingHeader() {
  const { theme, toggleTheme, user, authLoading } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const isAuthenticated = !authLoading && Boolean(user);

  useEffect(() => {
    const handleScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 12);
      if (y < 220) {
        setActiveSection(null);
      }
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });

    const sectionElements = HEADER_LINKS.map((item) =>
      document.getElementById(item.id)
    ).filter((el): el is HTMLElement => Boolean(el));

    if (sectionElements.length === 0 || typeof IntersectionObserver === "undefined") {
      return () => window.removeEventListener("scroll", handleScroll);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (window.scrollY < 220) return;
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target?.id) {
          setActiveSection(visible[0].target.id);
        }
      },
      {
        rootMargin: "-25% 0px -55% 0px",
        threshold: [0.1, 0.35, 0.6],
      }
    );

    for (const el of sectionElements) {
      observer.observe(el);
    }

    return () => {
      window.removeEventListener("scroll", handleScroll);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  return (
    <div className="sticky top-4 sm:top-6 z-[var(--z-header)] mt-4 sm:mt-6 px-3 sm:px-8 lg:px-12 pointer-events-none">
      <header
        className={cn(
          "pointer-events-auto mx-auto flex h-[64px] sm:h-[72px] w-full max-w-[1440px] items-center justify-between gap-4 sm:gap-6 rounded-full border border-[var(--border-primary)] bg-[var(--bg-header)] px-4 sm:px-5 lg:px-6 transition-[box-shadow,background-color,border-color] duration-[var(--motion-standard)]",
          scrolled
            ? "shadow-[var(--shadow-elevated)]"
            : "shadow-[0_6px_18px_-10px_rgba(0,0,0,0.14)]"
        )}
      >
        {/* Left: Brand Identity */}
        <Link
          href="/"
          aria-label="FraudGraph AI Home"
          className="inline-flex items-center shrink-0 rounded-full py-1 pr-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <FraudGraphLogo />
        </Link>

        {/* Center: Section Anchor Links */}
        <nav
          aria-label="Public Page Sections"
          className="hidden lg:flex items-center gap-1.5"
        >
          {HEADER_LINKS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setActiveSection(item.id)}
                className={cn(
                  "rounded-full px-3.5 py-2 text-[15px] font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                  isActive
                    ? "bg-[var(--bg-selected)] text-[var(--nav-active-fg)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--nav-hover-bg)] hover:text-[var(--text-primary)]"
                )}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Right: Circular Utility Toggle + Pill CTAs */}
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <button
            type="button"
            data-testid="theme-toggle"
            onClick={toggleTheme}
            title={
              theme === "obsidian"
                ? "Switch to Soft Grey & Violet light theme"
                : "Switch to Charcoal & Amber dark theme"
            }
            aria-label={`Switch to ${
              theme === "obsidian"
                ? "Soft Grey & Violet light"
                : "Charcoal & Amber dark"
            } theme`}
            className="inline-flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border-primary)] bg-[var(--bg-secondary)] text-[var(--text-primary)] hover:border-[var(--border-interactive)] hover:bg-[var(--nav-hover-bg)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
          >
            {theme === "obsidian" ? (
              <Sun className="h-[18px] w-[18px]" aria-hidden="true" />
            ) : (
              <Moon className="h-[18px] w-[18px]" aria-hidden="true" />
            )}
          </button>

          {isAuthenticated ? (
            <Link
              href="/dashboard"
              className={buttonVariants({
                variant: "primary",
                size: "md",
                className:
                  "hidden sm:inline-flex h-11 min-h-[44px] rounded-full px-5 lg:px-6 text-[15px] font-medium whitespace-nowrap",
              })}
            >
              <span>Open Dashboard</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          ) : (
            <div className="hidden sm:flex items-center gap-2.5">
              <Link
                href="/login"
                className={buttonVariants({
                  variant: "ghost",
                  size: "md",
                  className:
                    "h-11 min-h-[44px] rounded-full px-4 text-[15px] font-medium whitespace-nowrap",
                })}
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className={buttonVariants({
                  variant: "primary",
                  size: "md",
                  className:
                    "h-11 min-h-[44px] rounded-full px-5 lg:px-6 text-[15px] font-medium whitespace-nowrap",
                })}
              >
                <span>Get Started</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          )}

          {/* Circular Mobile / Tablet Drawer Toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-controls="landing-mobile-menu"
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            className="inline-flex lg:hidden h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border-primary)] bg-[var(--bg-secondary)] text-[var(--text-primary)] hover:border-[var(--border-interactive)] hover:bg-[var(--nav-hover-bg)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
          >
            {mobileMenuOpen ? (
              <X className="h-[18px] w-[18px]" aria-hidden="true" />
            ) : (
              <Menu className="h-[18px] w-[18px]" aria-hidden="true" />
            )}
          </button>
        </div>
      </header>

      {/* Non-clipping Floating Mobile / Tablet Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          id="landing-mobile-menu"
          className="pointer-events-auto lg:hidden mx-auto mt-2.5 w-full max-w-[1440px] rounded-[20px] border border-[var(--border-primary)] bg-[var(--bg-header)] p-4 shadow-[var(--shadow-elevated)] space-y-4"
        >
          <nav aria-label="Mobile Public Navigation" className="flex flex-col space-y-1">
            {HEADER_LINKS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => {
                    setActiveSection(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={cn(
                    "flex h-11 items-center rounded-full px-4 text-[16px] font-medium transition-colors",
                    isActive
                      ? "bg-[var(--bg-selected)] text-[var(--nav-active-fg)]"
                      : "text-[var(--text-primary)] hover:bg-[var(--nav-hover-bg)]"
                  )}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          <div className="border-t border-[var(--border-subtle)] pt-3.5 flex flex-col sm:hidden gap-2.5">
            {isAuthenticated ? (
              <Link
                href="/dashboard"
                onClick={() => setMobileMenuOpen(false)}
                className={buttonVariants({
                  variant: "primary",
                  size: "lg",
                  className: "w-full rounded-full",
                })}
              >
                Open Dashboard
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link
                  href="/register"
                  onClick={() => setMobileMenuOpen(false)}
                  className={buttonVariants({
                    variant: "primary",
                    size: "lg",
                    className: "w-full rounded-full",
                  })}
                >
                  Get Started
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className={buttonVariants({
                    variant: "outline",
                    size: "lg",
                    className: "w-full rounded-full",
                  })}
                >
                  Sign In
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
