"use client";

import { useEffect, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export type RealtimeConnectionState =
  | "disconnected"
  | "connecting"
  | "subscribed"
  | "error";

export function useRealtimeChannelStatus(
  enabled: boolean,
  userId: string | null,
  onJobEvent?: () => void
) {
  const [status, setStatus] = useState<RealtimeConnectionState>("disconnected");
  const [eventCount, setEventCount] = useState(0);

  useEffect(() => {
    if (!enabled || !userId) {
      return;
    }

    const supabase = getSupabaseBrowserClient();
    let activeChannel: RealtimeChannel | null = null;
    let isMounted = true;

    const channel = supabase
      .channel(`fg-user-jobs-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "background_jobs",
          filter: `owner_id=eq.${userId}`,
        },
        () => {
          if (!isMounted) return;
          setEventCount((c) => c + 1);
          onJobEvent?.();
        }
      )
      .subscribe((subState) => {
        if (!isMounted) return;
        if (subState === "SUBSCRIBED") {
          setStatus("subscribed");
        } else if (subState === "CHANNEL_ERROR" || subState === "TIMED_OUT") {
          setStatus("error");
        } else if (subState === "CLOSED") {
          setStatus("disconnected");
        } else {
          setStatus("connecting");
        }
      });

    activeChannel = channel;

    return () => {
      isMounted = false;
      if (activeChannel) {
        void supabase.removeChannel(activeChannel);
      }
      setStatus("disconnected");
    };
  }, [enabled, userId, onJobEvent]);

  return { status, eventCount };
}
