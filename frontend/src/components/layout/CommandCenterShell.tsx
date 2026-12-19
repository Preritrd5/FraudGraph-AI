"use client";

import React, { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  Bell,
  BrainCircuit,
  BriefcaseBusiness,
  ChartNoAxesCombined,
  ChevronsUpDown,
  Database,
  FileChartColumn,
  FlaskConical,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Network,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  PlayCircle,
  Search,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Sun,
  User,
  Users,
  X,
} from "lucide-react";
import { motion } from "motion/react";
import { useTheme } from "@/components/providers/AppProviders";
import { FraudGraphLogo } from "@/components/layout/FraudGraphLogo";
import { LoadingSpinner } from "@/components/shared/loading";
import { Button, buttonVariants } from "@/components/ui/Button";
import { Dialog, DrawerContent } from "@/components/ui/ModalAndDrawer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/RadixControls";
import { Breadcrumbs } from "@/components/ui/FeedbackStates";
import { PageHeader } from "@/components/ui/PageHeader";
import { backendApi } from "@/lib/api/client";
import { platformApi } from "@/lib/api/platform";
import { cn } from "@/lib/utils";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  match?: "exact" | "prefix";
}

interface NavGroup {
  heading: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    heading: "Workspace",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard, match: "exact" },
      { label: "Transaction Monitor", href: "/transactions", icon: Activity, match: "exact" },
      { label: "Transaction Replay", href: "/transactions/replay", icon: PlayCircle, match: "prefix" },
    ],
  },
  {
    heading: "AI Assistance",
    items: [
      { label: "AI Assistant", href: "/ai-assistant", icon: Sparkles, match: "prefix" },
    ],
  },
  {
    heading: "Fraud Intelligence",
    items: [
      { label: "Graph Intelligence", href: "/graph", icon: Network, match: "prefix" },
      { label: "Account Intelligence", href: "/accounts", icon: Users, match: "prefix" },
      { label: "Fraud Alerts", href: "/alerts", icon: ShieldAlert, match: "prefix" },
      { label: "Explainable AI", href: "/explainability", icon: BrainCircuit, match: "prefix" },
    ],
  },
  {
    heading: "Investigation",
    items: [
      { label: "Investigation Cases", href: "/investigations", icon: BriefcaseBusiness, match: "exact" },
      { label: "Reports", href: "/reports", icon: FileChartColumn, match: "prefix" },
    ],
  },
  {
    heading: "Machine Learning",
    items: [
      { label: "Dataset Management", href: "/datasets", icon: Database, match: "prefix" },
      { label: "ML Laboratory", href: "/ml-lab", icon: FlaskConical, match: "exact" },
      { label: "Model Evaluation", href: "/evaluation", icon: ChartNoAxesCombined, match: "prefix" },
    ],
  },
];

function getInitials(nameOrEmail?: string | null): string {
  const clean = (nameOrEmail || "").trim();
  if (!clean) return "FG";
  if (clean.includes("@")) {
    return clean.slice(0, 2).toUpperCase();
  }
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export function CommandCenterShell({
  pageTitle,
  subtitle = "Monitor transactions, identify suspicious activity and investigate financial networks.",
  breadcrumbs,
  fullWidth = false,
  headerActions,
  children,
}: {
  pageTitle: string;
  subtitle?: string;
  breadcrumbs: Array<{ label: string; href?: string }>;
  fullWidth?: boolean;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    theme,
    toggleTheme,
    user,
    authLoading,
    sidebarCollapsed: collapsed,
    setSidebarCollapsed: setCollapsed,
    signOut,
  } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [searchValue, setSearchValue] = useState("");
  const [searchScope, setSearchScope] = useState<"accounts" | "transactions">("accounts");
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [searchNavigating, startSearchTransition] = useTransition();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!mobileSearchOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileSearchOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileSearchOpen]);

  const { data: navSummary } = useQuery({
    queryKey: ["analytics", "nav-summary", user?.id],
    queryFn: () => platformApi.getAnalyticsSummary(),
    enabled: Boolean(user),
    staleTime: 30_000,
  });

  const { data: userProfile } = useQuery({
    queryKey: ["user-profile", user?.id],
    queryFn: () => backendApi.getProfile(),
    enabled: Boolean(user),
    staleTime: 60_000,
  });

  const openAlertsCount = navSummary?.open_alerts ?? 0;
  const compactAlertsCount = openAlertsCount > 999 ? "999+" : String(openAlertsCount);
  const displayName =
    userProfile?.display_name?.trim() ||
    (user?.user_metadata?.display_name as string | undefined) ||
    "Investigator";
  const initials = getInitials(displayName || user?.email);

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchValue.trim();
    if (!q) return;
    setMobileSearchOpen(false);
    startSearchTransition(() => {
      router.push(`/${searchScope}?search=${encodeURIComponent(q)}`);
    });
  };

  const showSidebarAuthSection = Boolean(
    user || authLoading || (pathname !== "/" && pathname !== "/login" && pathname !== "/register")
  );

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
      router.replace("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  const renderNavItem = (item: NavItem, isMobile: boolean) => {
    const Icon = item.icon;
    const isExact = item.match === "exact" || item.href === "/";
    const active = isExact
      ? pathname === item.href
      : pathname === item.href || pathname.startsWith(`${item.href}/`);
    const isCollapsedDesktop = collapsed && !isMobile;

    return (
      <Link
        key={item.href}
        href={item.href}
        prefetch={false}
        onClick={() => isMobile && setMobileOpen(false)}
        aria-current={active ? "page" : undefined}
        aria-label={isCollapsedDesktop ? item.label : undefined}
        title={isCollapsedDesktop ? item.label : undefined}
        className={cn(
          "group relative flex h-11 min-h-[44px] items-center justify-between gap-2.5 rounded-[8px] px-3 text-[15px] font-medium leading-[1.4] transition-colors duration-[var(--motion-micro)]",
          isCollapsedDesktop && "justify-center px-0",
          active
            ? "bg-[var(--nav-active-bg)] text-[var(--nav-active-fg)]"
            : "bg-transparent text-[var(--text-secondary)] hover:bg-[var(--nav-hover-bg)] hover:text-[var(--text-primary)]"
        )}
      >
        {active && !isCollapsedDesktop && (
          <span
            aria-hidden="true"
            className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[var(--nav-active-indicator)]"
          />
        )}
        <div className={cn("flex items-center gap-2.5 min-w-0", isCollapsedDesktop && "justify-center")}>
          <Icon
            className={cn(
              "h-[19px] w-[19px] stroke-[1.75] shrink-0 transition-colors",
              active
                ? "text-[var(--nav-active-fg)]"
                : "text-[var(--text-muted)] group-hover:text-[var(--text-primary)]"
            )}
            aria-hidden="true"
          />
          {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
        </div>
        {(!collapsed || isMobile) && item.href === "/alerts" && openAlertsCount > 0 && (
          <span
            title={`${openAlertsCount.toLocaleString()} open alerts awaiting human review`}
            aria-label={`${openAlertsCount.toLocaleString()} open alerts awaiting human review`}
            className="shrink-0 rounded-full bg-[var(--status-danger-bg)] px-2 py-0.5 text-[12px] font-medium leading-4 text-[var(--status-danger)]"
          >
            {compactAlertsCount}
          </span>
        )}
      </Link>
    );
  };

  const renderNavGroups = (isMobile = false) => {
    const isCollapsedDesktop = collapsed && !isMobile;
    return (
      <nav
        aria-label="Primary Navigation"
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3 py-5 space-y-6"
      >
        {NAV_GROUPS.map((group, idx) => (
          <div key={group.heading}>
            {!isCollapsedDesktop ? (
              <p className="px-3 mb-2.5 text-[12px] font-semibold uppercase tracking-[0.04em] text-[var(--text-muted)] select-none">
                {group.heading}
              </p>
            ) : (
              idx > 0 && (
                <div
                  aria-hidden="true"
                  className="mx-2 mb-2.5 h-px bg-[var(--border-subtle)]"
                />
              )
            )}
            <div className="space-y-1.5">
              {group.items.map((item) => renderNavItem(item, isMobile))}
            </div>
          </div>
        ))}
      </nav>
    );
  };

  const renderProfileAccountFooter = (isMobile = false) => {
    const isCollapsedDesktop = collapsed && !isMobile;

    if (!showSidebarAuthSection && !user) {
      return null;
    }

    if (authLoading) {
      return (
        <div className="px-3 py-2 flex items-center gap-2 text-[13px] text-[var(--text-muted)]">
          <LoadingSpinner size="sm" tone="muted" label="Restoring session..." />
          {!isCollapsedDesktop && <span>Restoring session...</span>}
        </div>
      );
    }

    if (!user) {
      return (
        <Link
          href="/login"
          onClick={() => isMobile && setMobileOpen(false)}
          className={buttonVariants({
            variant: "primary",
            size: isCollapsedDesktop ? "icon-compact" : "md",
            className: "w-full",
          })}
          aria-label="Sign in"
          title={isCollapsedDesktop ? "Sign In" : undefined}
        >
          <LogIn className="h-4 w-4 shrink-0" />
          {!isCollapsedDesktop && <span>Sign In</span>}
        </Link>
      );
    }

    return (
      <div>
        {!isCollapsedDesktop && (
          <p className="px-3 mb-2 text-[12px] font-semibold uppercase tracking-[0.04em] text-[var(--text-muted)] select-none">
            Account
          </p>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              data-testid="sidebar-account-trigger"
              aria-label="Open account menu"
              title={isCollapsedDesktop ? `${displayName} — Account & Settings` : undefined}
              className={cn(
                "w-full flex items-center justify-between gap-3 rounded-[10px] px-2.5 py-2 text-left transition-colors hover:bg-[var(--nav-hover-bg)] cursor-pointer",
                isCollapsedDesktop && "justify-center px-0 py-1.5"
              )}
            >
              <div className={cn("flex items-center gap-3 min-w-0", isCollapsedDesktop && "justify-center")}>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--nav-active-bg)] text-[var(--nav-active-fg)] font-heading text-[13px] font-semibold">
                  {initials}
                </span>
                {!isCollapsedDesktop && (
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-medium text-[var(--text-primary)] leading-tight">
                      {displayName}
                    </p>
                    <p className="text-[12px] text-[var(--text-muted)] leading-tight mt-0.5">
                      My account
                    </p>
                  </div>
                )}
              </div>
              {!isCollapsedDesktop && (
                <ChevronsUpDown className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
              )}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side={isMobile ? "top" : "right"} align="end">
            <DropdownMenuLabel className="space-y-0.5">
              <p className="text-[14px] font-semibold text-[var(--text-primary)]">{displayName}</p>
              <p className="text-[12px] font-normal text-[var(--text-muted)] truncate max-w-[200px]">
                {user.email}
              </p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => {
                if (isMobile) setMobileOpen(false);
                router.push("/settings#account");
              }}
            >
              <User className="h-4 w-4 text-[var(--text-muted)]" />
              <span>My Profile</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                if (isMobile) setMobileOpen(false);
                router.push("/settings#preferences");
              }}
            >
              <Settings className="h-4 w-4 text-[var(--text-muted)]" />
              <span>Preferences</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                if (isMobile) setMobileOpen(false);
                router.push("/settings#appearance");
              }}
            >
              <Palette className="h-4 w-4 text-[var(--text-muted)]" />
              <span>Appearance</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => {
                if (isMobile) setMobileOpen(false);
                router.push("/settings#accessibility");
              }}
            >
              <SlidersHorizontal className="h-4 w-4 text-[var(--text-muted)]" />
              <span>Accessibility</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={signingOut}
              onSelect={(e) => {
                if (signingOut) {
                  e.preventDefault();
                  return;
                }
                if (isMobile) setMobileOpen(false);
                void handleSignOut();
              }}
              className="text-[var(--status-danger)]"
            >
              {signingOut ? (
                <LoadingSpinner size="sm" tone="muted" label="Signing out..." />
              ) : (
                <LogOut className="h-4 w-4" />
              )}
              <span>{signingOut ? "Signing out..." : "Sign Out"}</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
  };

  return (
    <div className="min-h-screen flex bg-[var(--bg-app)] text-[var(--text-primary)]">
      <a
        href="#main-workspace"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-[8px] focus:bg-[var(--accent-primary)] focus:px-3.5 focus:py-2 text-[14px] focus:font-semibold focus:text-[var(--accent-primary-fg)]"
      >
        Skip to main workspace
      </a>

      {/* Desktop Collapsible Sidebar: 248px expanded / 68px collapsed */}
      <aside
        aria-label="Workspace Sidebar"
        className={cn(
          "hidden lg:flex flex-col shrink-0 h-screen sticky top-0 z-[var(--z-sidebar)] border-r border-[var(--border-primary)] bg-[var(--bg-sidebar)] transition-[width] duration-[var(--motion-standard)]",
          collapsed ? "w-[68px]" : "w-[248px]"
        )}
      >
        {/* Brand Header (72px height matching global header) */}
        <div
          className={cn(
            "flex h-[72px] shrink-0 items-center border-b border-[var(--border-subtle)] px-3.5",
            collapsed ? "justify-center px-2" : "justify-between"
          )}
        >
          <Link href="/" aria-label="FraudGraph AI Public Home" title="FraudGraph AI Home">
            <FraudGraphLogo compact={collapsed} />
          </Link>
          {!collapsed && (
            <Button
              variant="ghost"
              size="icon-compact"
              onClick={() => setCollapsed(true)}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
            >
              <PanelLeftClose className="h-4 w-4" />
            </Button>
          )}
        </div>

        {/* Grouped Navigation (Scrollable middle region) */}
        {renderNavGroups(false)}

        {/* Bottom Account Profile Avatar & Settings Footer */}
        <div className="shrink-0 border-t border-[var(--border-subtle)] px-3 py-4 space-y-2">
          {collapsed && (
            <Button
              variant="ghost"
              size="icon-compact"
              className="w-full"
              onClick={() => setCollapsed(false)}
              aria-label="Expand sidebar"
              title="Expand sidebar"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </Button>
          )}
          {renderProfileAccountFooter(false)}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col pt-3 sm:pt-4">
        {/* Floating Curved Application Header (72px height, 24px radius) */}
        <div className="sticky top-3 sm:top-4 z-[var(--z-header)] mx-3 sm:mx-5 lg:mx-6 pointer-events-none">
          <header
            className={cn(
              "pointer-events-auto flex h-[64px] sm:h-[72px] w-full items-center justify-between gap-2.5 sm:gap-4 rounded-[20px] sm:rounded-[24px] border border-[var(--border-primary)] bg-[var(--bg-header)] px-3.5 sm:px-5 lg:px-6 transition-[box-shadow,background-color,border-color] duration-[var(--motion-standard)]",
              scrolled
                ? "shadow-[var(--shadow-elevated)]"
                : "shadow-[0_6px_18px_-10px_rgba(0,0,0,0.12)]"
            )}
          >
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
                className="inline-flex lg:hidden h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border-primary)] bg-[var(--bg-secondary)] text-[var(--text-primary)] hover:border-[var(--border-interactive)] hover:bg-[var(--nav-hover-bg)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
              >
                <Menu className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>
              <div className="hidden sm:block lg:hidden shrink-0">
                <FraudGraphLogo compact />
              </div>
              <div className="min-w-0">
                <Breadcrumbs items={breadcrumbs} />
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5 lg:gap-3 shrink-0">
              {user && (
                <form
                  onSubmit={handleGlobalSearch}
                  role="search"
                  aria-label="Global workspace search"
                  className="hidden md:flex h-11 w-[264px] lg:w-[310px] items-center rounded-full border border-[var(--border-primary)] bg-[var(--bg-secondary)] pl-1.5 pr-2.5 transition-[border-color,box-shadow] focus-within:border-[var(--accent-primary)] focus-within:ring-2 focus-within:ring-[var(--focus-ring)]"
                >
                  <select
                    aria-label="Global search category"
                    value={searchScope}
                    onChange={(e) =>
                      setSearchScope(e.target.value as "accounts" | "transactions")
                    }
                    className="h-8 shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-header)] pl-2.5 pr-2 text-[13px] font-medium text-[var(--text-secondary)] focus:outline-none cursor-pointer"
                  >
                    <option value="accounts">Accounts</option>
                    <option value="transactions">Transactions</option>
                  </select>
                  <div className="relative flex flex-1 items-center min-w-0">
                    <Search
                      className="pointer-events-none ml-2.5 h-4 w-4 shrink-0 text-[var(--text-muted)]"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={searchValue}
                      onChange={(e) => setSearchValue(e.target.value)}
                      placeholder={
                        searchScope === "accounts"
                          ? "Search accounts..."
                          : "Search transactions..."
                      }
                      aria-label="Search accounts or transactions"
                      className="h-10 w-full min-w-0 bg-transparent pl-2 pr-1 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                    />
                    {searchNavigating && (
                      <LoadingSpinner size="sm" tone="accent" label="Searching workspace..." />
                    )}
                  </div>
                </form>
              )}

              {user && (
                <button
                  type="button"
                  onClick={() => setMobileSearchOpen((prev) => !prev)}
                  aria-expanded={mobileSearchOpen}
                  aria-controls="mobile-global-search"
                  aria-label={mobileSearchOpen ? "Close search bar" : "Open search bar"}
                  className="inline-flex md:hidden h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border-primary)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:border-[var(--border-interactive)] hover:text-[var(--text-primary)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
                >
                  {mobileSearchOpen ? (
                    <X className="h-[18px] w-[18px]" aria-hidden="true" />
                  ) : (
                    <Search className="h-[18px] w-[18px]" aria-hidden="true" />
                  )}
                </button>
              )}

              {user && (
                <Link
                  href="/alerts"
                  title={`${openAlertsCount.toLocaleString()} open alerts awaiting review`}
                  aria-label={`Open alerts queue (${openAlertsCount.toLocaleString()} open alerts)`}
                  className="relative inline-flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border-primary)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:border-[var(--border-interactive)] hover:bg-[var(--nav-hover-bg)] hover:text-[var(--text-primary)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
                  {openAlertsCount > 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute -top-1.5 -right-1.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#B91C1C] px-1.5 text-[11px] font-semibold leading-none text-white shadow-sm"
                    >
                      {compactAlertsCount}
                    </span>
                  )}
                </Link>
              )}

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
                  theme === "obsidian" ? "Soft Grey & Violet light" : "Charcoal & Amber dark"
                } theme`}
                className="inline-flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border-primary)] bg-[var(--bg-secondary)] text-[var(--text-primary)] hover:border-[var(--border-interactive)] hover:bg-[var(--nav-hover-bg)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
              >
                {theme === "obsidian" ? (
                  <Sun className="h-[18px] w-[18px]" aria-hidden="true" />
                ) : (
                  <Moon className="h-[18px] w-[18px]" aria-hidden="true" />
                )}
              </button>
            </div>
          </header>

          {user && mobileSearchOpen && (
            <div
              id="mobile-global-search"
              className="pointer-events-auto md:hidden mt-2.5 rounded-[20px] border border-[var(--border-primary)] bg-[var(--bg-header)] p-3 shadow-[var(--shadow-elevated)]"
            >
              <form
                onSubmit={handleGlobalSearch}
                role="search"
                aria-label="Mobile workspace search"
                className="flex items-center gap-2"
              >
                <select
                  aria-label="Mobile global search category"
                  value={searchScope}
                  onChange={(e) =>
                    setSearchScope(e.target.value as "accounts" | "transactions")
                  }
                  className="h-10 shrink-0 rounded-full border border-[var(--border-primary)] bg-[var(--bg-secondary)] px-3 text-[13px] font-medium text-[var(--text-secondary)] focus:outline-none"
                >
                  <option value="accounts">Accounts</option>
                  <option value="transactions">Transactions</option>
                </select>
                <div className="relative flex flex-1 items-center rounded-full border border-[var(--border-primary)] bg-[var(--bg-secondary)] px-3">
                  <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                  <input
                    type="search"
                    autoFocus
                    value={searchValue}
                    onChange={(e) => setSearchValue(e.target.value)}
                    placeholder={
                      searchScope === "accounts"
                        ? "Search accounts..."
                        : "Search transactions..."
                    }
                    aria-label="Mobile search accounts or transactions"
                    className="h-10 w-full min-w-0 bg-transparent pl-2 text-[14px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                  />
                </div>
                <Button type="submit" variant="primary" size="sm" className="h-10 rounded-full px-4">
                  Go
                </Button>
              </form>
            </div>
          )}
        </div>

        {/* Main Workspace: single authoritative owner of responsive page padding (16/24/32px) */}
        <motion.main
          id="main-workspace"
          initial={{ opacity: 0.96 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.16 }}
          className={cn(
            "flex-1 min-w-0 w-full mx-auto px-4 py-5 md:px-6 md:py-6 lg:px-8 lg:pt-6 lg:pb-8 space-y-8",
            !fullWidth && "max-w-[1440px]"
          )}
        >
          <PageHeader title={pageTitle} description={subtitle} actions={headerActions} />

          {children}
        </motion.main>
      </div>

      {/* Mobile Navigation Drawer */}
      <Dialog open={mobileOpen} onOpenChange={setMobileOpen}>
        <DrawerContent
          side="left"
          title="FraudGraph AI"
          description="Workspace Navigation"
          className="w-[min(310px,86vw)] bg-[var(--bg-sidebar)] text-[var(--text-primary)] p-3"
        >
          <div className="flex flex-col h-full min-h-0 justify-between">
            {renderNavGroups(true)}
            <div className="shrink-0 border-t border-[var(--border-subtle)] px-1 py-4">
              {renderProfileAccountFooter(true)}
            </div>
          </div>
        </DrawerContent>
      </Dialog>
    </div>
  );
}
