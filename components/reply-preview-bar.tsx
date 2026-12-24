import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { theme } from "@/constants/theme";
import { getChatMediaKind } from "@/lib/chat-media";
import type { ChatMessageRecord } from "@/types/messaging";

type ReplyPreviewBarProps = {
  senderLabel: string;
  preview: string;
  isOwn?: boolean;
  replyMessage?: ChatMessageRecord | null;
  onClose?: () => void;
  variant?: "composer" | "bubble";
};

export function ReplyPreviewBar({
  senderLabel,
  preview,
  isOwn = false,
  replyMessage = null,
  onClose,
  variant = "composer",
}: ReplyPreviewBarProps) {
  const mediaKind =
    replyMessage && replyMessage.media_url
      ? getChatMediaKind(replyMessage)
      : null;
  const showThumbnail =
    variant === "composer" && mediaKind === "image" && replyMessage?.media_url;

  return (
    <View
      style={[
        styles.container,
        variant === "composer" ? styles.containerComposer : styles.containerBubble,
        isOwn ? styles.containerOwn : styles.containerOther,
      ]}
    >
      <View
        style={[
          styles.accent,
          isOwn ? styles.accentOwn : styles.accentOther,
        ]}
      />

      <View style={styles.content}>
        <Text
          numberOfLines={1}
          style={[
            styles.sender,
            isOwn ? styles.senderOwn : styles.senderOther,
          ]}
        >
          {senderLabel}
        </Text>
        <Text
          numberOfLines={variant === "composer" ? 2 : 3}
          style={[
            styles.preview,
            isOwn ? styles.previewOwn : styles.previewOther,
          ]}
        >
          {preview}
        </Text>
      </View>

      {showThumbnail ? (
        <Image
          source={replyMessage.media_url!}
          contentFit="cover"
          style={styles.thumbnail}
          recyclingKey={replyMessage.media_path ?? replyMessage.id}
          cachePolicy="memory-disk"
        />
      ) : null}

      {onClose ? (
        <Pressable
          onPress={onClose}
          hitSlop={8}
          style={({ pressed }) => [styles.closeButton, pressed && styles.pressed]}
        >
          <Ionicons
            name="close"
            size={18}
            color={theme.colors.textMuted}
          />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: theme.spacing.sm,
    borderRadius: 12,
    overflow: "hidden",
  },
  containerComposer: {
    marginBottom: theme.spacing.sm,
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.sm,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  containerBubble: {
    marginBottom: 4,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 10,
  },
  containerOwn: {
    backgroundColor: "rgba(255,255,255,0.14)",
  },
  containerOther: {
    backgroundColor: theme.colors.surfaceAlt,
  },
  accent: {
    width: 4,
    borderRadius: 2,
    alignSelf: "stretch",
  },
  accentOwn: {
    backgroundColor: "rgba(255,255,255,0.92)",
  },
  accentOther: {
    backgroundColor: theme.colors.accent,
  },
  content: {
    flex: 1,
    gap: 2,
    justifyContent: "center",
  },
  sender: {
    ...theme.typeScale.caption,
    fontWeight: "700",
  },
  senderOwn: {
    color: "rgba(255,255,255,0.95)",
  },
  senderOther: {
    color: theme.colors.accent,
  },
  preview: {
    ...theme.typeScale.caption,
  },
  previewOwn: {
    color: "rgba(255,255,255,0.82)",
  },
  previewOther: {
    color: theme.colors.textSecondary,
  },
  thumbnail: {
    width: 42,
    height: 42,
    borderRadius: 8,
    backgroundColor: theme.colors.surfaceAlt,
  },
  closeButton: {
    alignSelf: "center",
    padding: 4,
  },
  pressed: {
    opacity: 0.75,
  },
});
