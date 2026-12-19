"use client";

import { useRealtimeContext } from "@/components/providers/AppProviders";

/**
 * Consumes the singleton session-scoped Supabase Realtime subscription
 * managed at AppProviders root so navigating between Dashboard, Transaction Monitor,
 * Replay, Alerts, and Investigations never spawns duplicate realtime channels.
 */
export function usePlatformRealtime(_enabled: boolean, _userId: string | null) {
  void _enabled;
  void _userId;
  return useRealtimeContext();
}
