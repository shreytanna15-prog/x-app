import Constants from "expo-constants";
import { useCallback, useState } from "react";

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
  spaceId?: string;
  callId?: string;
  startMuted?: boolean;
};

const WEB_UNSUPPORTED_MESSAGE =
  "Voice is not available in the browser. Use the Erudite app on a device.";

const EXPO_GO_UNSUPPORTED_MESSAGE =
  "Voice needs a native dev build (not Expo Go). Run: npx expo run:android — or install your EAS dev client, then start Metro with npx expo start.";

export function useLiveKitVoice({
  startMuted = false,
}: Options): LiveKitVoiceState {
  const isExpoGo = Constants.executionEnvironment === "storeClient";
  const [isMuted, setIsMuted] = useState(startMuted);
  const [isSpeakerOn, setIsSpeakerOn] = useState(true);
  const [error, setError] = useState<string | null>(
    isExpoGo ? EXPO_GO_UNSUPPORTED_MESSAGE : WEB_UNSUPPORTED_MESSAGE,
  );

  const connect = useCallback(async () => {
    setError(isExpoGo ? EXPO_GO_UNSUPPORTED_MESSAGE : WEB_UNSUPPORTED_MESSAGE);
  }, [isExpoGo]);

  const disconnect = useCallback(async () => {
    setError(null);
  }, []);

  const mute = useCallback(async () => {
    setIsMuted(true);
  }, []);

  const unmute = useCallback(async () => {
    setIsMuted(false);
  }, []);

  const setSpeakerOn = useCallback(async (enabled: boolean) => {
    setIsSpeakerOn(enabled);
  }, []);

  const toggleSpeaker = useCallback(async () => {
    setIsSpeakerOn((current) => !current);
  }, []);

  return {
    isConnected: false,
    isConnecting: false,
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
