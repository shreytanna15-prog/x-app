import Constants from "expo-constants";
import { Platform } from "react-native";

export type { LiveKitVoiceState } from "./use-livekit-voice-stub";

type StubHook = (typeof import("./use-livekit-voice-stub"))["useLiveKitVoice"];
type Opts = Parameters<StubHook>[0];
type Result = ReturnType<StubHook>;

/**
 * Single entry point — do not add `.native.ts` / `.web.ts` siblings here.
 * Metro would auto-pick those on mobile/web and load WebRTC native code in Expo Go.
 */
export function useLiveKitVoice(opts: Opts): Result {
  const isExpoGo =
    Platform.OS !== "web" && Constants.executionEnvironment === "storeClient";

  if (Platform.OS === "web" || isExpoGo) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("./use-livekit-voice-stub").useLiveKitVoice(opts) as Result;
  }

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("./use-livekit-voice-dev-build").useLiveKitVoice(opts) as Result;
}
