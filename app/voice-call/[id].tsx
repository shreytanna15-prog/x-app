import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { theme } from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
import { useLiveKitVoice } from "@/hooks/use-livekit-voice";
import { useVoiceCall } from "@/hooks/use-voice-call";
import * as voiceCalls from "@/lib/voice-calls";

import { supabase } from "@/lib/supabase";
import type { VoiceCall } from "@/types/voice-call";

export default function VoiceCallScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const callId = useMemo(() => {
    const raw = params.id;
    if (Array.isArray(raw)) return raw[0] ?? "";
    return raw ?? "";
  }, [params.id]);

  const { top, bottom } = useSafeAreaInsets();
  const router = useRouter();
  const { profile } = useAuth();

  const [callData, setCallData] = useState<VoiceCall | null>(null);
  const [otherUserName, setOtherUserName] = useState("");
  const [otherUserAvatar, setOtherUserAvatar] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [duration, setDuration] = useState(0);
  const durationIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const { activeCall, endCall, error: callError } = useVoiceCall();

  // LiveKit audio connection
  const liveKit = useLiveKitVoice({
    callId,
    startMuted: false,
  });

  const liveKitDisconnectRef = useRef(liveKit.disconnect);
  liveKitDisconnectRef.current = liveKit.disconnect;

  // Keep call row fresh (answer flow: DB is active before global hook state updates)
  useEffect(() => {
    if (!callId) return;
    const channel = supabase
      .channel(`voice_call_row:${callId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "voice_calls",
          filter: `id=eq.${callId}`,
        },
        (payload) => {
          const row = payload.new as VoiceCall | undefined;
          if (row?.id === callId) setCallData(row);
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [callId]);

  // Load call data
  useEffect(() => {
    if (!callId) {
      setIsLoading(false);
      return;
    }
    const loadCallData = async () => {
      try {
        setIsLoading(true);
        const call = await voiceCalls.fetchCallById(callId);
        if (call) {
          setCallData(call);

          // Fetch other user's info
          if (call.caller_id === profile?.id) {
            // We're calling someone, show callee info
            const { data } = await supabase
              .from("profiles")
              .select("full_name, username, avatar_path")
              .eq("id", call.callee_id)
              .single();
            if (data) {
              setOtherUserName(data.full_name);
              setOtherUserAvatar(data.avatar_path);
            }
          } else {
            // We're being called, show caller info
            const { data } = await supabase
              .from("profiles")
              .select("full_name, username, avatar_path")
              .eq("id", call.caller_id)
              .single();
            if (data) {
              setOtherUserName(data.full_name);
              setOtherUserAvatar(data.avatar_path);
            }
          }
        }
      } catch (err) {
        console.error("Error loading call data:", err);
      } finally {
        setIsLoading(false);
      }
    };

    loadCallData();
  }, [callId, profile?.id]);

  const callIsActive =
    (activeCall?.id === callId && activeCall?.status === "active") ||
    (callData?.id === callId && callData?.status === "active");

  // Connect to LiveKit when this call is active (DB + hook so we do not miss the transition)
  useEffect(() => {
    if (!callIsActive) return;
    if (liveKit.isConnected || liveKit.isConnecting) return;
    void liveKit.connect();
  }, [
    callIsActive,
    liveKit.isConnected,
    liveKit.isConnecting,
    liveKit.connect,
  ]);

  useEffect(() => {
    return () => {
      void liveKitDisconnectRef.current();
    };
  }, [callId]);

  // Automatically exit if the call is ended remotely
  useEffect(() => {
    if (
      callData &&
      ["ended", "missed", "declined"].includes(callData.status)
    ) {
      void liveKitDisconnectRef.current();
      router.back();
    }
  }, [callData?.status, router]);

  // Start duration timer when call is active (hook or DB row)
  useEffect(() => {
    if (!callIsActive) {
      if (durationIntervalRef.current) {
        clearInterval(durationIntervalRef.current);
        durationIntervalRef.current = null;
      }
      setDuration(0);
      return;
    }

    durationIntervalRef.current = setInterval(() => {
      setDuration((d) => d + 1);
    }, 1000);

    return () => {
      if (durationIntervalRef.current) {
        clearInterval(durationIntervalRef.current);
        durationIntervalRef.current = null;
      }
    };
  }, [callIsActive]);

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
  };

  const handleEndCall = useCallback(async () => {
    try {
      await endCall();
      await liveKit.disconnect();
      router.back();
    } catch (err) {
      Alert.alert("Error", "Failed to end call");
    }
  }, [endCall, liveKit.disconnect, router]);

  if (!callId) {
    return (
      <View
        style={[styles.container, { paddingTop: top, paddingBottom: bottom }]}
      >
        <Text style={styles.loadingText}>Invalid call link.</Text>
        <TouchableOpacity onPress={() => router.back()} style={{ marginTop: 16 }}>
          <Text style={styles.errorText}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (isLoading) {
    return (
      <View
        style={[styles.container, { paddingTop: top, paddingBottom: bottom }]}
      >
        <Text style={styles.loadingText}>Loading call...</Text>
      </View>
    );
  }

  return (
    <View
      style={[styles.container, { paddingTop: top, paddingBottom: bottom }]}
    >
      <View style={styles.headerArea}>
        <Text style={styles.status}>
          {callData?.status === "ringing"
            ? "Calling..."
            : callIsActive
              ? formatDuration(duration)
              : "Connecting..."}
        </Text>
      </View>

      <View style={styles.centerContent}>
        {otherUserAvatar ? (
          <Image source={{ uri: otherUserAvatar }} style={styles.largeAvatar} />
        ) : (
          <View style={[styles.largeAvatar, styles.avatarPlaceholder]}>
            <Ionicons
              name="person-circle"
              size={120}
              color={theme.colors.accent}
            />
          </View>
        )}
        <Text style={styles.userName}>{otherUserName}</Text>
      </View>

      <View style={styles.controls}>
        <TouchableOpacity
          style={[
            styles.controlButton,
            liveKit.isMuted
              ? styles.muteButtonActive
              : styles.muteButtonInactive,
          ]}
          onPress={liveKit.isMuted ? liveKit.unmute : liveKit.mute}
        >
          <Ionicons
            name={liveKit.isMuted ? "mic-off" : "mic"}
            size={24}
            color="white"
          />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.controlButton, styles.endCallButton]}
          onPress={handleEndCall}
        >
          <Ionicons name="call" size={24} color="white" />
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.controlButton,
            liveKit.isSpeakerOn
              ? styles.speakerButtonActive
              : styles.speakerButton,
          ]}
          onPress={() => void liveKit.toggleSpeaker()}
          disabled={!liveKit.isConnected}
        >
          <Ionicons
            name={liveKit.isSpeakerOn ? "volume-high" : "volume-medium"}
            size={24}
            color="white"
          />
        </TouchableOpacity>
      </View>

      {(callError || liveKit.error) && (
        <View style={styles.errorBanner}>
          {callError ? (
            <Text style={styles.errorText}>{callError}</Text>
          ) : null}
          {liveKit.error ? (
            <Text style={styles.errorText}>{liveKit.error}</Text>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
    justifyContent: "space-between",
  },
  headerArea: {
    paddingVertical: 16,
    alignItems: "center",
  },
  status: {
    fontSize: 16,
    color: theme.colors.textSecondary,
    fontWeight: "500",
  },
  centerContent: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  largeAvatar: {
    width: 120,
    height: 120,
    borderRadius: 60,
    marginBottom: 24,
  },
  avatarPlaceholder: {
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: theme.colors.border,
  },
  userName: {
    fontSize: 24,
    fontWeight: "600",
    color: theme.colors.text,
  },
  controls: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 20,
    paddingHorizontal: 16,
    paddingBottom: 32,
  },
  controlButton: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: "center",
    alignItems: "center",
  },
  muteButtonInactive: {
    backgroundColor: theme.colors.border,
  },
  muteButtonActive: {
    backgroundColor: "#EF4444",
  },
  endCallButton: {
    backgroundColor: "#EF4444",
    width: 70,
    height: 70,
    borderRadius: 35,
  },
  speakerButton: {
    backgroundColor: theme.colors.border,
  },
  speakerButtonActive: {
    backgroundColor: theme.colors.accent,
  },
  loadingText: {
    fontSize: 16,
    color: theme.colors.textSecondary,
    textAlign: "center",
  },
  errorBanner: {
    backgroundColor: "#FEE2E2",
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginHorizontal: 16,
    borderRadius: 6,
    marginBottom: 8,
  },
  errorText: {
    color: "#DC2626",
    fontSize: 12,
  },
});
