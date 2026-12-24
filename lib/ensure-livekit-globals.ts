import Constants from "expo-constants";
import { Platform } from "react-native";

type RegisterState = "pending" | "ok" | "failed";

let registerState: RegisterState = "pending";

function isRunningInsideExpoGo(): boolean {
  return Constants.executionEnvironment === "storeClient";
}

/**
 * Must run before any `@livekit/react-native` / WebRTC usage.
 * Skips entirely in Expo Go (no LiveKit native binary — loading it can hard-crash before JS logs).
 */
export function ensureLiveKitGlobals(): void {
  if (Platform.OS === "web" || registerState !== "pending") {
    return;
  }
  if (isRunningInsideExpoGo()) {
    registerState = "failed";
    return;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const livekit = require("@livekit/react-native") as typeof import("@livekit/react-native");
    livekit.registerGlobals();
    registerState = "ok";
  } catch (error) {
    console.warn(
      "[LiveKit] registerGlobals failed — use a dev/production build with LiveKit native modules:",
      error,
    );
    registerState = "failed";
  }
}

export function isLiveKitNativeAvailable(): boolean {
  return registerState === "ok";
}
