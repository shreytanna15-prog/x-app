import {
  AndroidAudioTypePresets,
  AudioSession,
  getDefaultAppleAudioConfigurationForMode,
} from "@livekit/react-native";
import { Platform } from "react-native";

/**
 * Voice-call audio setup. Must run before {@link AudioSession.startAudioSession}.
 */
export async function configureVoiceCallAudio() {
  await AudioSession.configureAudio({
    android: {
      preferredOutputList: ["speaker", "earpiece", "headset", "bluetooth"],
      audioTypeOptions: {
        ...AndroidAudioTypePresets.communication,
        forceHandleAudioRouting: true,
      },
    },
    ios: {
      defaultOutput: "speaker",
    },
  });
}

/**
 * Routes call audio to the loudspeaker or earpiece / default output.
 */
export async function applyVoiceCallSpeakerRoute(enabled: boolean) {
  if (Platform.OS === "ios") {
    await AudioSession.setAppleAudioConfiguration(
      getDefaultAppleAudioConfigurationForMode("localAndRemote", enabled),
    );
    await AudioSession.selectAudioOutput(
      enabled ? "force_speaker" : "default",
    );
    return;
  }

  const outputs = await AudioSession.getAudioOutputs();
  const target = enabled ? "speaker" : "earpiece";

  if (outputs.includes(target)) {
    await AudioSession.selectAudioOutput(target);
    return;
  }

  // Fall back to the first available route (e.g. headset/bluetooth).
  const fallback = outputs.find((id) => id !== target) ?? outputs[0];
  if (fallback) {
    await AudioSession.selectAudioOutput(fallback);
  }
}
