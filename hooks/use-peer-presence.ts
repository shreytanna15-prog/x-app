import { useEffect, useState } from "react";

import { usePresence } from "@/providers/presence-provider";
import { formatPeerPresenceLabel } from "@/lib/time";
import { supabase } from "@/lib/supabase";

export function usePeerPresence(
  peerId: string | undefined,
  initialLastSeenAt: string | null | undefined,
) {
  const { isUserOnline } = usePresence();
  const [lastSeenAt, setLastSeenAt] = useState(initialLastSeenAt ?? null);

  useEffect(() => {
    setLastSeenAt(initialLastSeenAt ?? null);
  }, [initialLastSeenAt, peerId]);

  useEffect(() => {
    if (!peerId) {
      return;
    }

    const channel = supabase
      .channel(`peer-last-seen:${peerId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "profiles",
          filter: `id=eq.${peerId}`,
        },
        (payload) => {
          const next = payload.new as { last_seen_at?: string | null };

          if (next.last_seen_at) {
            setLastSeenAt(next.last_seen_at);
          }
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [peerId]);

  const isOnline = peerId ? isUserOnline(peerId) : false;
  const label = formatPeerPresenceLabel(isOnline, lastSeenAt);

  return {
    isOnline,
    lastSeenAt,
    label,
  };
}
