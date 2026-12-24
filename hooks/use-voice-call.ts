/**
 * use-voice-call.ts
 *
 * React hook that manages 1-to-1 voice call state.
 *
 * Responsibilities:
 *  - Tracks incoming ringing calls via Supabase Realtime
 *  - Tracks active calls for the current user
 *  - Provides functions to initiate, answer, decline, and end calls
 */
import type { RealtimeChannel } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";

import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/lib/supabase";
import * as voiceCalls from "@/lib/voice-calls";
import type { EnrichedVoiceCall, VoiceCall } from "@/types/voice-call";

export type VoiceCallHookState = {
  incomingCall: EnrichedVoiceCall | null;
  activeCall: VoiceCall | null;
  missedCalls: EnrichedVoiceCall[];
  isLoading: boolean;
  error: string | null;
  initiateCall: (calleeId: string) => Promise<VoiceCall>;
  answerCall: () => Promise<void>;
  declineCall: () => Promise<void>;
  endCall: () => Promise<void>;
};

export function useVoiceCall(): VoiceCallHookState {
  const { profile } = useAuth();
  const [incomingCall, setIncomingCall] = useState<EnrichedVoiceCall | null>(
    null,
  );
  const [activeCall, setActiveCall] = useState<VoiceCall | null>(null);
  const [missedCalls, setMissedCalls] = useState<EnrichedVoiceCall[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const channelRef = useRef<RealtimeChannel | null>(null);

  // Load initial state
  useEffect(() => {
    if (!profile?.id) return;

    const loadInitialState = async () => {
      try {
        setIsLoading(true);
        setError(null);

        const [incomingCalls, activeCalls, missed] = await Promise.all([
          voiceCalls.fetchIncomingRingingCalls(),
          voiceCalls.fetchActiveCall(),
          voiceCalls.fetchMissedCalls(),
        ]);

        // Take first incoming call if any
        setIncomingCall(incomingCalls[0] || null);
        setActiveCall(activeCalls);
        setMissedCalls(missed);
      } catch (err: any) {
        setError(err?.message ?? "Failed to load call state");
      } finally {
        setIsLoading(false);
      }
    };

    loadInitialState();
  }, [profile?.id]);

  // Subscribe to call updates via Realtime
  useEffect(() => {
    if (!profile?.id) return;

    const channel = supabase
      .channel("voice_calls_changes")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "voice_calls",
          filter: `or(caller_id.eq.${profile.id},callee_id.eq.${profile.id})`,
        },
        async (payload) => {
          console.log("[useVoiceCall] Realtime update:", payload);

          // Refresh the state based on call status
          const call = payload.new as VoiceCall | null;

          if (call?.status === "ringing" && call.callee_id === profile.id) {
            // New incoming call
            const incomingCalls = await voiceCalls.fetchIncomingRingingCalls();
            setIncomingCall(incomingCalls[0] || null);
          } else if (call?.status === "active") {
            // Call was answered
            setActiveCall(call);
            // Clear the incoming call if it matches the active one
            setIncomingCall((current) => (current?.id === call.id ? null : current));
          } else if (
            call?.status === "declined" ||
            call?.status === "missed" ||
            call?.status === "ended"
          ) {
            // Call ended
            setActiveCall((current) => (current?.id === call.id ? null : current));
            setIncomingCall((current) => (current?.id === call.id ? null : current));

            // Refresh missed calls
            const missed = await voiceCalls.fetchMissedCalls();
            setMissedCalls(missed);
          }
        },
      )
      .subscribe((status) => {
        console.log("[useVoiceCall] Subscription status:", status);
      });

    channelRef.current = channel;

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile?.id]);

  const initiateCall = useCallback(
    async (calleeId: string): Promise<VoiceCall> => {
      try {
        setError(null);
        const call = await voiceCalls.initiateVoiceCall(calleeId);
        return call;
      } catch (err: any) {
        const message = err?.message ?? "Failed to initiate call";
        setError(message);
        throw err;
      }
    },
    [],
  );

  const answerCall = useCallback(async () => {
    try {
      if (!incomingCall) {
        throw new Error("No incoming call to answer");
      }

      setError(null);
      await voiceCalls.respondToCall(incomingCall.id, true);
      const refreshed = await voiceCalls.fetchCallById(incomingCall.id);
      if (refreshed?.status === "active") {
        setActiveCall(refreshed);
      }
      const incomingCalls = await voiceCalls.fetchIncomingRingingCalls();
      setIncomingCall(incomingCalls[0] || null);
    } catch (err: any) {
      const message = err?.message ?? "Failed to answer call";
      setError(message);
      throw err;
    }
  }, [incomingCall]);

  const declineCall = useCallback(async () => {
    try {
      if (!incomingCall) {
        throw new Error("No incoming call to decline");
      }

      setError(null);
      await voiceCalls.respondToCall(incomingCall.id, false);
      // The realtime subscription will update the state
    } catch (err: any) {
      const message = err?.message ?? "Failed to decline call";
      setError(message);
      throw err;
    }
  }, [incomingCall]);

  const endCall = useCallback(async () => {
    try {
      if (!activeCall && !incomingCall) {
        throw new Error("No active call to end");
      }

      setError(null);
      const callId = activeCall?.id || incomingCall?.id;
      if (!callId) throw new Error("Call ID not found");

      await voiceCalls.endVoiceCall(callId);
      // The realtime subscription will update the state
    } catch (err: any) {
      const message = err?.message ?? "Failed to end call";
      setError(message);
      throw err;
    }
  }, [activeCall, incomingCall]);

  return {
    incomingCall,
    activeCall,
    missedCalls,
    isLoading,
    error,
    initiateCall,
    answerCall,
    declineCall,
    endCall,
  };
}
