import { Ionicons } from "@expo/vector-icons";
import { useEvent } from "expo";
import { Image } from "expo-image";
import { VideoView, useVideoPlayer } from "expo-video";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { theme } from "@/constants/theme";
import {
  getCachedVideoUri,
  resolveVideoPlaybackUri,
  type ChatMediaKind,
} from "@/lib/chat-media";

type ChatMediaViewerModalProps = {
  visible: boolean;
  kind: ChatMediaKind;
  url: string | null;
  title?: string | null;
  cacheKey?: string | null;
  mimeType?: string | null;
  onClose: () => void;
};

function ModalVideoPlayer({
  uri,
  onError,
}: {
  uri: string;
  onError: (message: string) => void;
}) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
    p.play();
  });
  const statusChange = useEvent(player, "statusChange", {
    status: player.status,
  });

  useEffect(() => {
    if (statusChange.status === "error") {
      onError("This video could not be played on your device.");
    }
  }, [statusChange.status, onError]);

  return (
    <VideoView
      player={player}
      style={styles.video}
      contentFit="contain"
      nativeControls
      fullscreenOptions={{ enable: true }}
      allowsPictureInPicture
    />
  );
}

export function ChatMediaViewerModal({
  visible,
  kind,
  url,
  title,
  cacheKey,
  onClose,
}: ChatMediaViewerModalProps) {
  const insets = useSafeAreaInsets();
  const [localUri, setLocalUri] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || kind !== "video" || !url) {
      setLocalUri(null);
      setPlaybackError(null);
      setPreparing(false);
      return;
    }

    let cancelled = false;

    async function prepareVideo(remoteUrl: string) {
      setPlaybackError(null);

      if (cacheKey) {
        const cached = getCachedVideoUri(cacheKey);

        if (cached) {
          setLocalUri(cached);
          setPreparing(false);
          return;
        }
      }

      setPreparing(true);
      setLocalUri(null);

      try {
        const playbackUri = cacheKey
          ? await resolveVideoPlaybackUri(cacheKey, remoteUrl)
          : remoteUrl;

        if (!cancelled) {
          setLocalUri(playbackUri);
        }
      } catch {
        if (!cancelled) {
          setPlaybackError("Unable to load this video. Please try again.");
        }
      } finally {
        if (!cancelled) {
          setPreparing(false);
        }
      }
    }

    void prepareVideo(url);

    return () => {
      cancelled = true;
    };
  }, [visible, kind, url, cacheKey]);

  return (
    <Modal
      visible={visible}
      animationType="fade"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        <View
          style={[
            styles.header,
            { paddingTop: insets.top + theme.spacing.sm },
          ]}
        >
          <Pressable
            onPress={onClose}
            style={({ pressed }) => [
              styles.headerButton,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="close" size={24} color={theme.colors.text} />
          </Pressable>
          <Text numberOfLines={1} style={styles.headerTitle}>
            {title ?? (kind === "video" ? "Video" : "Photo")}
          </Text>
          <View style={styles.headerSpacer} />
        </View>

        <View
          style={[
            styles.content,
            { paddingBottom: insets.bottom + theme.spacing.md },
          ]}
        >
          {!url ? (
            <View style={styles.fallback}>
              <ActivityIndicator size="large" color={theme.colors.accent} />
            </View>
          ) : kind === "video" ? (
            <>
              {preparing ? (
                <View style={styles.fallback}>
                  <ActivityIndicator size="large" color={theme.colors.accent} />
                  <Text style={styles.loadingLabel}>Preparing video...</Text>
                </View>
              ) : playbackError ? (
                <View style={styles.fallback}>
                  <Ionicons
                    name="alert-circle-outline"
                    size={42}
                    color={theme.colors.danger}
                  />
                  <Text style={styles.errorText}>{playbackError}</Text>
                </View>
              ) : localUri ? (
                <ModalVideoPlayer
                  uri={localUri}
                  onError={(message) => setPlaybackError(message)}
                />
              ) : null}
            </>
          ) : (
            <Image
              source={url}
              contentFit="contain"
              style={styles.image}
              transition={120}
            />
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#050505",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
    backgroundColor: theme.colors.background,
  },
  headerButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  headerSpacer: {
    width: 40,
  },
  headerTitle: {
    flex: 1,
    textAlign: "center",
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
  },
  content: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: theme.spacing.md,
  },
  image: {
    width: "100%",
    height: "100%",
  },
  video: {
    width: "100%",
    height: "100%",
  },
  fallback: {
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.lg,
  },
  loadingLabel: {
    ...theme.typeScale.subhead,
    color: theme.colors.textMuted,
  },
  errorText: {
    ...theme.typeScale.subhead,
    color: theme.colors.danger,
    textAlign: "center",
  },
  pressed: {
    opacity: 0.85,
  },
});
