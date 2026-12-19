"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { MotionConfig } from "motion/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { RealtimeChannel, User } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { backendApi } from "@/lib/api/client";
import type { RealtimeConnectionState } from "@/hooks/useRealtimeStatus";
import { AssistantProvider } from "@/components/ai/AssistantProvider";
import { FloatingAssistant } from "@/components/ai/FloatingAssistant";

export interface PlatformRealtimeState {
  status: RealtimeConnectionState;
  lastEventAt: string | null;
  eventCount: number;
}

const RealtimeContext = createContext<PlatformRealtimeState>({
  status: "disconnected",
  lastEventAt: null,
  eventCount: 0,
});

export function useRealtimeContext(): PlatformRealtimeState {
  return useContext(RealtimeContext);
}

export type ThemeMode = "obsidian" | "arctic";

interface ThemeContextValue {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  reducedMotion: boolean;
  setReducedMotion: (val: boolean) => void;
  user: User | null;
  authLoading: boolean;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (collapsed: boolean) => void;
  signOut: () => Promise<void>;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within AppProviders");
  }
  return ctx;
}

function subscribeReducedMotion(cb: () => void) {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function getReducedMotionSnapshot() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function subscribeColorScheme(cb: () => void) {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(prefers-color-scheme: light)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function getColorSchemeSnapshot(): ThemeMode {
  if (typeof window === "undefined") return "arctic";
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const prefersLight = window.matchMedia("(prefers-color-scheme: light)").matches;
  if (prefersDark && !prefersLight) return "obsidian";
  return "arctic";
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const osTheme = useSyncExternalStore<ThemeMode>(
    subscribeColorScheme,
    getColorSchemeSnapshot,
    () => "arctic"
  );
  const osReducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    () => false
  );

  const [themeOverride, setThemeOverride] = useState<ThemeMode | null>(null);
  const [motionOverride, setMotionOverride] = useState<boolean | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [rtStatus, setRtStatus] = useState<RealtimeConnectionState>("disconnected");
  const [rtLastEventAt, setRtLastEventAt] = useState<string | null>(null);
  const [rtEventCount, setRtEventCount] = useState(0);
  const userEditedThemeRef = useRef(false);
  const lastSyncedUserIdRef = useRef<string | null>(null);
  const prefWriteChainRef = useRef<Promise<void>>(Promise.resolve());

  const theme = themeOverride ?? osTheme;
  const reducedMotion = motionOverride ?? osReducedMotion;

  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 15_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  useEffect(() => {
    const root = document.documentElement;
    const dark = theme === "obsidian";
    root.setAttribute("data-theme", theme);
    root.setAttribute("data-color-mode", dark ? "dark" : "light");
    root.classList.toggle("dark", dark);
    root.setAttribute("data-reduced-motion", String(reducedMotion));
  }, [theme, reducedMotion]);

  // Synchronize Supabase Auth session and load PostgreSQL-persisted preferences
  useEffect(() => {
    let active = true;
    const supabase = getSupabaseBrowserClient();

    const syncPreferences = async (currentUser: User | null) => {
      if (!currentUser) {
        lastSyncedUserIdRef.current = null;
        userEditedThemeRef.current = false;
        return;
      }
      const userChanged = lastSyncedUserIdRef.current !== currentUser.id;
      if (userChanged) {
        lastSyncedUserIdRef.current = currentUser.id;
        userEditedThemeRef.current = false;
      }
      try {
        const prefs = await backendApi.getPreferences();
        if (!active) return;
        if (!userEditedThemeRef.current) {
          setThemeOverride(prefs.theme);
          setMotionOverride(prefs.reduced_motion);
        }
      } catch {
        // Backend may not be running in isolated static checks; keep current theme gracefully
      }
    };

    void supabase.auth
      .getUser()
      .then(({ data }) => {
        if (!active) return;
        setUser(data.user ?? null);
        setAuthLoading(false);
        void syncPreferences(data.user ?? null);
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        setAuthLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      setAuthLoading(false);
      if (nextUser) {
        void syncPreferences(nextUser);
      } else if (event === "SIGNED_OUT") {
        queryClient.clear();
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [queryClient]);

  // Single shared Supabase Realtime subscription per authenticated session
  // (navigating between Dashboard / Monitor / Replay / Alerts / Cases never creates duplicate channels)
  useEffect(() => {
    const uid = user?.id;
    if (!uid) {
      return;
    }
    const supabase = getSupabaseBrowserClient();
    let mounted = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const scheduleInvalidate = (keys: string[][]) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        if (!mounted) return;
        for (const k of keys) {
          void queryClient.invalidateQueries({ queryKey: k });
        }
      }, 450);
    };

    const recordRtEvent = () => {
      setRtLastEventAt(new Date().toISOString());
      setRtEventCount((c) => c + 1);
    };

    const channel: RealtimeChannel = supabase
      .channel(`fg-platform-${uid}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "alerts" }, () => {
        if (!mounted) return;
        recordRtEvent();
        scheduleInvalidate([["alerts"], ["analytics"], ["transactions"], ["graph"]]);
      })
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "replay_sessions",
          filter: `initiated_by=eq.${uid}`,
        },
        () => {
          if (!mounted) return;
          recordRtEvent();
          scheduleInvalidate([["replay"], ["transactions"], ["analytics"], ["graph"]]);
        }
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "ml_experiments" }, () => {
        if (!mounted) return;
        recordRtEvent();
        scheduleInvalidate([["ml"]]);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "investigation_cases" }, () => {
        if (!mounted) return;
        recordRtEvent();
        scheduleInvalidate([["cases"]]);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "case_evidence" }, () => {
        if (!mounted) return;
        recordRtEvent();
        scheduleInvalidate([["cases"]]);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "case_notes" }, () => {
        if (!mounted) return;
        recordRtEvent();
        scheduleInvalidate([["cases"]]);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "investigation_reports" }, () => {
        if (!mounted) return;
        recordRtEvent();
        scheduleInvalidate([["cases"]]);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "prediction_explanations" }, () => {
        if (!mounted) return;
        recordRtEvent();
        scheduleInvalidate([["explanation"], ["alerts"]]);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "background_jobs" }, () => {
        if (!mounted) return;
        recordRtEvent();
        scheduleInvalidate([["explanation"], ["ml"], ["cases"], ["jobs-list"]]);
      })
      .subscribe((subState) => {
        if (!mounted) return;
        if (subState === "SUBSCRIBED") {
          setRtStatus("subscribed");
          scheduleInvalidate([["analytics"], ["alerts"], ["replay"], ["cases"]]);
        } else if (subState === "CHANNEL_ERROR" || subState === "TIMED_OUT") {
          setRtStatus("error");
        } else if (subState === "CLOSED") {
          setRtStatus("disconnected");
        } else {
          setRtStatus("connecting");
        }
      });

    return () => {
      mounted = false;
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
      setRtStatus("disconnected");
      setRtEventCount(0);
    };
  }, [user?.id, queryClient]);

  const setTheme = useCallback(
    (next: ThemeMode) => {
      userEditedThemeRef.current = true;
      setThemeOverride(next);
      if (user) {
        prefWriteChainRef.current = prefWriteChainRef.current.then(() =>
          backendApi.updatePreferences({ theme: next }).then(
            () => undefined,
            () => undefined
          )
        );
      }
    },
    [user]
  );

  const toggleTheme = useCallback(() => {
    const next = theme === "obsidian" ? "arctic" : "obsidian";
    setTheme(next);
  }, [theme, setTheme]);

  const setReducedMotion = useCallback(
    (val: boolean) => {
      setMotionOverride(val);
      if (user) {
        void backendApi.updatePreferences({ reduced_motion: val }).catch(() => {});
      }
    },
    [user]
  );

  const signOut = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    await supabase.auth.signOut();
    queryClient.clear();
    setUser(null);
  }, [queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeContext.Provider
        value={{
          theme,
          setTheme,
          toggleTheme,
          reducedMotion,
          setReducedMotion,
          user,
          authLoading,
          sidebarCollapsed,
          setSidebarCollapsed,
          signOut,
        }}
      >
        <MotionConfig reducedMotion={reducedMotion ? "always" : "user"}>
          <RealtimeContext.Provider
            value={{
              status: user ? rtStatus : "disconnected",
              lastEventAt: user ? rtLastEventAt : null,
              eventCount: user ? rtEventCount : 0,
            }}
          >
            <AssistantProvider>
              {children}
              <FloatingAssistant />
            </AssistantProvider>
          </RealtimeContext.Provider>
        </MotionConfig>
      </ThemeContext.Provider>
    </QueryClientProvider>
  );
}
