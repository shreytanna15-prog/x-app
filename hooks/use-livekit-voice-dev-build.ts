/**
 * use-livekit-voice.ts
 *
 * React hook that manages a LiveKit WebRTC audio connection for a Voice Space.
 *
 * Architecture:
 *  - Supabase Presence = source of truth for signaling (roles, mute state, participant list)
 *  - LiveKit = pure audio transport (WebRTC)
 *
 * Responsibilities:
 *  - Fetches a signed LiveKit token from the local dev server or Supabase Edge Function.
 *  - Connects to / disconnects from the LiveKit room.
 *  - Publishes the local microphone track when the user is a speaker/host.
 *  - Exposes mute/unmute and connection state so the screen can sync with Supabase.
 */
import { AudioSession } from "@livekit/react-native";
import Constants from "expo-constants";
import { Room, RoomEvent, Track } from "livekit-client";
import { useCallback, useEffect, useRef, useState } from "react";
import { PermissionsAndroid, Platform } from "react-native";

import { getAuthAccessToken, requireUserId } from "@/lib/auth-session";
import { ensureLiveKitGlobals, isLiveKitNativeAvailable } from "@/lib/ensure-livekit-globals";
import { supabase } from "@/lib/supabase";
import {
  applyVoiceCallSpeakerRoute,
  configureVoiceCallAudio,
} from "@/lib/voice-audio-session";

export type LiveKitVoiceState = {
  isConnected: boolean;
  isConnecting: boolean;
  isMuted: boolean;
  isSpeakerOn: boolean;
  error: string | null;
  mute: () => Promise<void>;
  unmute: () => Promise<void>;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  toggleSpeaker: () => Promise<void>;
  setSpeakerOn: (enabled: boolean) => Promise<void>;
};

type Options = {
  spaceId?: string; // For group voice spaces
  callId?: string; // For 1-to-1 voice calls
  /** Whether the user should start muted. Always true for listeners. */
  startMuted?: boolean;
};

const TOKEN_ENDPOINT = "livekit-token";

const getDevTokenUrl = () => {
  const host = Constants.expoConfig?.hostUri?.split(":").shift() ?? "localhost";
  return `http://${host}:8082`;
};

const DEV_TOKEN_URL = getDevTokenUrl();

async function fetchLiveKitToken(
  roomId: string, // Either space ID or call ID
  userId: string,
  isCallId: boolean,
): Promise<{ token: string; url: string }> {
  // 1. Try local dev server in development
  if (__DEV__) {
    try {
      const payload = isCallId
        ? { call_id: roomId, user_id: userId }
        : { space_id: roomId, user_id: userId };

      const res = await fetch(DEV_TOKEN_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.token && data.url) return data;
      }
    } catch {
      console.log(
        "[useLiveKitVoice] Local dev server not reachable, falling back to Supabase...",
      );
    }
  }

  // 2. Fallback to Supabase Edge Function
  const accessToken = await getAuthAccessToken();
  if (!accessToken) throw new Error("Not authenticated");

  const payload = isCallId ? { call_id: roomId } : { space_id: roomId };

  const { data: funcData, error: funcError } = await supabase.functions.invoke(
    TOKEN_ENDPOINT,
    {
      body: payload,
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  );

  if (funcError)
    throw new Error(funcError.message ?? "Failed to fetch LiveKit token");
  if (!funcData?.token || !funcData?.url)
    throw new Error("Invalid token response");

  return { token: funcData.token, url: funcData.url };
}

export function useLiveKitVoice({
  spaceId,
  callId,
  startMuted = false,
}: Options): LiveKitVoiceState {
  const roomId = callId || spaceId;
  const isCallId = !!callId;
  const [isConnecting, setIsConnecting] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [isMuted, setIsMuted] = useState(startMuted);
  const [isSpeakerOn, setIsSpeakerOn] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const roomRef = useRef<Room | null>(null);
  /** Prevents overlapping connect() (e.g. Strict Mode / rapid effect re-runs). */
  const connectLockRef = useRef(false);

  // Clean up room on unmount
  useEffect(() => {
    return () => {
      if (roomRef.current) {
        void roomRef.current.disconnect();
        roomRef.current = null;
      }
    };
  }, []);

  const connect = useCallback(async () => {
    if (connectLockRef.current || roomRef.current) return;
    connectLockRef.current = true;

    try {
      setIsConnecting(true);
      setError(null);

      ensureLiveKitGlobals();
      if (!isLiveKitNativeAvailable()) {
        throw new Error(
          "Voice requires a development or production build with LiveKit (not supported in Expo Go).",
        );
      }

      if (!roomId) {
        throw new Error("No room ID provided (spaceId or callId)");
      }

      if (Platform.OS === "android") {
        const permissions = [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO];
        if (typeof Platform.Version === "number" && Platform.Version >= 31) {
          permissions.push(PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT);
        }
        const granted = await PermissionsAndroid.requestMultiple(permissions);
        if (granted[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO] !== PermissionsAndroid.RESULTS.GRANTED) {
          throw new Error("Microphone permission is required for voice calls.");
        }
      }

      await configureVoiceCallAudio();
      await AudioSession.startAudioSession();

      // Identify current user
      const userId = await requireUserId();

      // Fetch token (local dev or Supabase edge function)
      console.log(
        "[useLiveKitVoice] Fetching token for room:",
        roomId,
        "user:",
        userId,
      );
      const { token, url } = await fetchLiveKitToken(roomId, userId, isCallId);
      if (!url?.trim()) {
        throw new Error("LiveKit server URL missing");
      }

      // Create and connect room
      const room = new Room();
      roomRef.current = room;

      room.on(RoomEvent.Connected, () => {
        setIsConnected(true);
        setIsConnecting(false);
      });

      room.on(RoomEvent.Disconnected, () => {
        setIsConnected(false);
        setIsConnecting(false);
        roomRef.current = null;
      });

      room.on(RoomEvent.LocalTrackPublished, () => {
        const micTrack = room.localParticipant.getTrackPublication(
          Track.Source.Microphone,
        );
        if (micTrack) {
          setIsMuted(micTrack.isMuted);
        }
      });

      await room.connect(url, token, {
        autoSubscribe: true,
      });

      // Publish mic track if not starting muted
      if (!startMuted) {
        await room.localParticipant.setMicrophoneEnabled(true);
      }

      await applyVoiceCallSpeakerRoute(true);
      setIsSpeakerOn(true);
      setIsConnected(true);
      setIsConnecting(false);
    } catch (err: any) {
      const message = err?.message ?? "Failed to connect to audio";
      setError(message);
      setIsConnecting(false);
      setIsConnected(false);
      console.error("[useLiveKitVoice] connect error:", err);
      try {
        if (roomRef.current) {
          await roomRef.current.disconnect();
        }
      } catch {
        /* ignore */
      }
      roomRef.current = null;
      try {
        await AudioSession.stopAudioSession();
      } catch {
        /* ignore */
      }
    } finally {
      connectLockRef.current = false;
    }
  }, [roomId, isCallId, startMuted]);

  const disconnect = useCallback(async () => {
    try {
      if (roomRef.current) {
        await roomRef.current.disconnect();
        roomRef.current = null;
      }
      await AudioSession.stopAudioSession();
      setIsConnected(false);
      setIsConnecting(false);
      setIsSpeakerOn(true);
    } catch (err) {
      console.error("[useLiveKitVoice] disconnect error:", err);
    }
  }, []);

  const setSpeakerOn = useCallback(async (enabled: boolean) => {
    try {
      await applyVoiceCallSpeakerRoute(enabled);
      setIsSpeakerOn(enabled);
    } catch (err) {
      console.error("[useLiveKitVoice] setSpeakerOn error:", err);
    }
  }, []);

  const toggleSpeaker = useCallback(async () => {
    await setSpeakerOn(!isSpeakerOn);
  }, [isSpeakerOn, setSpeakerOn]);

  const mute = useCallback(async () => {
    try {
      if (roomRef.current) {
        await roomRef.current.localParticipant.setMicrophoneEnabled(false);
      }
      setIsMuted(true);
    } catch (err) {
      console.error("[useLiveKitVoice] mute error:", err);
    }
  }, []);

  const unmute = useCallback(async () => {
    try {
      if (roomRef.current) {
        await roomRef.current.localParticipant.setMicrophoneEnabled(true);
      }
      setIsMuted(false);
    } catch (err) {
      console.error("[useLiveKitVoice] unmute error:", err);
    }
  }, []);

  return {
    isConnected,
    isConnecting,
    isMuted,
    isSpeakerOn,
    error,
    mute,
    unmute,
    connect,
    disconnect,
    toggleSpeaker,
    setSpeakerOn,
  };
}
