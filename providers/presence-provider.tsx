import type { RealtimeChannel } from "@supabase/supabase-js";
import type { PropsWithChildren } from "react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AppState } from "react-native";

import { useAuth } from "@/hooks/use-auth";
import { isScreenshotMode } from "@/lib/auth-config";
import { screenshotOnlineIds } from "@/mock/screenshot-data";
import { updateUserLastSeen, USER_PRESENCE_CHANNEL } from "@/lib/presence";
import { supabase } from "@/lib/supabase";

type PresenceContextValue = {
  isUserOnline: (userId: string) => boolean;
};

const PresenceContext = createContext<PresenceContextValue | null>(null);

type PresencePayload = {
  user_id: string;
};

function collectOnlineUserIds(channel: RealtimeChannel) {
  const state = channel.presenceState<PresencePayload>();
  const online = new Set<string>();

  for (const key of Object.keys(state)) {
    if ((state[key]?.length ?? 0) > 0) {
      online.add(key);
    }
  }

  return online;
}

export function PresenceProvider({ children }: PropsWithChildren) {
  const { session, profile } = useAuth();
  const userId = profile?.id ?? null;
  const channelRef = useRef<RealtimeChannel | null>(null);
  const [onlineUserIds, setOnlineUserIds] = useState<Set<string>>(new Set());

  const syncOnlineUsers = useCallback((channel: RealtimeChannel) => {
    setOnlineUserIds(collectOnlineUserIds(channel));
  }, []);

  const markOffline = useCallback(async () => {
    if (!userId) {
      return;
    }

    await updateUserLastSeen(userId);
    await channelRef.current?.untrack();
  }, [userId]);

  const markOnline = useCallback(async () => {
    if (!userId || !channelRef.current) {
      return;
    }

    await channelRef.current.track({ user_id: userId });
  }, [userId]);

  useEffect(() => {
    if (isScreenshotMode) {
      setOnlineUserIds(new Set(screenshotOnlineIds));
      return;
    }

    if (!session || !userId) {
      setOnlineUserIds(new Set());
      return;
    }

    const channel = supabase.channel(USER_PRESENCE_CHANNEL, {
      config: { presence: { key: userId } },
    });

    channel
      .on("presence", { event: "sync" }, () => syncOnlineUsers(channel))
      .on("presence", { event: "join" }, () => syncOnlineUsers(channel))
      .on("presence", { event: "leave" }, () => syncOnlineUsers(channel))
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await channel.track({ user_id: userId });
        }
      });

    channelRef.current = channel;

    const appStateSub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        void markOnline();
        return;
      }

      if (nextState === "background" || nextState === "inactive") {
        void markOffline();
      }
    });

    return () => {
      appStateSub.remove();
      void markOffline();
      void supabase.removeChannel(channel);
      channelRef.current = null;
      setOnlineUserIds(new Set());
    };
  }, [session, userId, syncOnlineUsers, markOffline, markOnline]);

  const value = useMemo<PresenceContextValue>(
    () => ({
      isUserOnline: (targetUserId: string) => onlineUserIds.has(targetUserId),
    }),
    [onlineUserIds],
  );

  return (
    <PresenceContext.Provider value={value}>{children}</PresenceContext.Provider>
  );
}

export function usePresence() {
  const context = useContext(PresenceContext);

  if (!context) {
    throw new Error("usePresence must be used within PresenceProvider");
  }

  return context;
}
