import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { VideoView, useVideoPlayer } from "expo-video";
import { memo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { ChatMediaViewerModal } from "@/components/chat-media-viewer-modal";
import { MessageStatusIcon } from "@/components/message-status-icon";
import { ReplyPreviewBar } from "@/components/reply-preview-bar";
import { theme } from "@/constants/theme";
import {
  getCachedVideoUri,
  getChatMediaKind,
  getDocumentFileName,
  getDocumentIconName,
  openChatDocument,
} from "@/lib/chat-media";
import { parseLocationMessage } from "@/lib/chat-location";
import { openExternalGoogleMaps } from "@/lib/external-maps";
import { getMessageDeliveryStatus } from "@/lib/message-status";
import {
  getMessageReplyPreview,
  isChatMessageDeleted,
} from "@/lib/message-reply";
import { formatMessageTimestamp } from "@/lib/time";
import type { ChatMessageRecord } from "@/types/messaging";

import { Avatar } from "./avatar";

type MessageBubbleProps = {
  message: ChatMessageRecord;
  isOwn: boolean;
  avatar?: string;
  showAvatar?: boolean;
  peerLastReadAt?: string | null;
  replyTarget?: ChatMessageRecord | null;
  replySenderLabel?: string | null;
  isSelected?: boolean;
};

function VideoPreview({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => {
    p.muted = true;
    p.pause();
  });

  return (
    <VideoView
      player={player}
      style={styles.videoPreview}
      contentFit="cover"
      nativeControls={false}
    />
  );
}

function MessageBubbleComponent({
  message,
  isOwn,
  avatar,
  showAvatar = false,
  peerLastReadAt = null,
  replyTarget = null,
  replySenderLabel = null,
  isSelected = false,
}: MessageBubbleProps) {
  const [viewerVisible, setViewerVisible] = useState(false);
  const [openingDocument, setOpeningDocument] = useState(false);

  const isDeleted = isChatMessageDeleted(message);
  const location = isDeleted ? null : parseLocationMessage(message.body);
  const mediaKind = getChatMediaKind(message);
  const hasMedia = !!message.media_url && !!mediaKind;
  const hasText = !!message.body && !location && mediaKind !== "document";
  const mediaOnly =
    hasMedia && !hasText && !location && mediaKind !== "document";
  const deliveryStatus = isOwn
    ? getMessageDeliveryStatus(message, peerLastReadAt)
    : null;
  const cachedVideoUri =
    mediaKind === "video" ? getCachedVideoUri(message.media_path) : null;
  const videoPreviewUri = cachedVideoUri ?? message.media_url ?? null;
  const showReplyQuote =
    !!replyTarget && !!replySenderLabel && !isDeleted;

  async function handleOpenDocument() {
    if (!message.media_url || openingDocument) {
      return;
    }

    const filename = getDocumentFileName(message);
    const isImageDoc =
      message.media_mime_type?.startsWith("image/") ||
      /\.(jpe?g|png|gif|webp|heic|bmp)$/i.test(filename.toLowerCase());

    if (isImageDoc) {
      setViewerVisible(true);
      return;
    }

    setOpeningDocument(true);

    try {
      await openChatDocument(
        message.media_url,
        filename,
        message.media_mime_type,
      );
    } catch (error) {
      Alert.alert(
        "Unable to open file",
        error instanceof Error
          ? error.message
          : "This file could not be opened.",
      );
    } finally {
      setOpeningDocument(false);
    }
  }

  return (
    <>
      <View
        style={[
          styles.row,
          isOwn ? styles.rowOwn : styles.rowOther,
          isSelected && styles.rowSelected,
        ]}
      >
        {!isOwn && showAvatar && avatar ? (
          <Avatar uri={avatar} size={24} />
        ) : (
          <View style={styles.spacer} />
        )}

        {isDeleted ? (
          <View
            style={[
              styles.bubble,
              styles.bubbleDeleted,
              isOwn ? styles.bubbleDeletedOwn : styles.bubbleDeletedOther,
            ]}
          >
            <Text
              style={[
                styles.deletedText,
                isOwn && styles.deletedTextOwn,
              ]}
            >
              This message was deleted
            </Text>
            <View style={styles.footerRow}>
              <Text style={[styles.timestamp, isOwn && styles.timestampOwn]}>
                {formatMessageTimestamp(message.created_at)}
              </Text>
              {deliveryStatus ? (
                <MessageStatusIcon status={deliveryStatus} tone="own" />
              ) : null}
            </View>
          </View>
        ) : (
        <View
          style={[
            styles.bubble,
            location &&
              (isOwn ? styles.bubbleLocationOwn : styles.bubbleLocation),
            mediaOnly && styles.bubbleMediaOnly,
            !mediaOnly &&
              !location &&
              (isOwn ? styles.bubbleOwn : styles.bubbleOther),
            !hasMedia && !isOwn && !location && styles.bubbleOtherBorder,
            isSelected && styles.bubbleSelected,
          ]}
        >
          {showReplyQuote ? (
            <ReplyPreviewBar
              variant="bubble"
              isOwn={isOwn}
              senderLabel={replySenderLabel}
              preview={getMessageReplyPreview(replyTarget)}
              replyMessage={replyTarget}
            />
          ) : null}

          {location ? (
            <LocationMessageCard location={location} isOwn={isOwn} />
          ) : null}

          {mediaKind === "video" && videoPreviewUri ? (
            <Pressable
              onPress={() => setViewerVisible(true)}
              style={({ pressed }) => [
                styles.videoCard,
                pressed && styles.pressed,
              ]}
            >
              <VideoPreview uri={videoPreviewUri} />
              <View style={styles.videoOverlay}>
                <View style={styles.playButton}>
                  <Ionicons
                    name="play"
                  size={24}
                  color={theme.colors.white}
                />
                </View>
              </View>
            </Pressable>
          ) : null}

          {mediaKind === "image" && message.media_url ? (
            <Pressable
              onPress={() => setViewerVisible(true)}
              style={({ pressed }) => [pressed && styles.pressed]}
            >
              <Image
                source={message.media_url}
                contentFit="cover"
                style={styles.media}
                recyclingKey={message.media_path ?? message.id}
                cachePolicy="memory-disk"
                transition={0}
              />
            </Pressable>
          ) : null}

          {mediaKind === "document" && message.media_url ? (
            <DocumentMessageCard
              filename={getDocumentFileName(message)}
              iconName={getDocumentIconName(
                getDocumentFileName(message),
                message.media_mime_type,
              )}
              isOwn={isOwn}
              opening={openingDocument}
              onPress={() => void handleOpenDocument()}
            />
          ) : null}

          {hasText ? (
            <Text style={[styles.messageText, isOwn && styles.messageTextOwn]}>
              {message.body}
            </Text>
          ) : null}

          <View style={styles.footerRow}>
            <Text style={[styles.timestamp, isOwn && styles.timestampOwn]}>
              {formatMessageTimestamp(message.created_at)}
            </Text>
            {deliveryStatus ? (
              <MessageStatusIcon status={deliveryStatus} tone="own" />
            ) : null}
          </View>
        </View>
        )}
      </View>

      <ChatMediaViewerModal
        visible={viewerVisible}
        kind={mediaKind === "video" ? "video" : "image"}
        url={message.media_url ?? null}
        cacheKey={message.media_path}
        mimeType={message.media_mime_type}
        title={
          mediaKind === "document"
            ? getDocumentFileName(message)
            : mediaKind === "video"
              ? "Video"
              : "Photo"
        }
        onClose={() => setViewerVisible(false)}
      />
    </>
  );
}

function DocumentMessageCard({
  filename,
  iconName,
  isOwn,
  opening,
  onPress,
}: {
  filename: string;
  iconName: "document-text" | "image" | "document";
  isOwn: boolean;
  opening: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={opening}
      style={({ pressed }) => [
        styles.documentCard,
        isOwn ? styles.documentCardOwn : styles.documentCardOther,
        pressed && styles.pressed,
      ]}
    >
      <View
        style={[
          styles.documentIconWrap,
          isOwn ? styles.documentIconWrapOwn : styles.documentIconWrapOther,
        ]}
      >
        {opening ? (
          <ActivityIndicator
            size="small"
            color={isOwn ? theme.colors.white : theme.colors.accent}
          />
        ) : (
          <Ionicons
            name={iconName}
            size={18}
            color={isOwn ? theme.colors.white : theme.colors.accent}
          />
        )}
      </View>

      <View style={styles.documentText}>
        <Text
          numberOfLines={2}
          style={[
            styles.documentName,
            isOwn && styles.documentNameOwn,
          ]}
        >
          {filename}
        </Text>
        <Text
          style={[
            styles.documentHint,
            isOwn && styles.documentHintOwn,
          ]}
        >
          Tap to open
        </Text>
      </View>

      <Ionicons
        name="open-outline"
        size={18}
        color={isOwn ? "rgba(255,255,255,0.8)" : theme.colors.textMuted}
      />
    </Pressable>
  );
}

function LocationMessageCard({
  location,
  isOwn,
}: {
  location: NonNullable<ReturnType<typeof parseLocationMessage>>;
  isOwn: boolean;
}) {
  return (
    <Pressable
      onPress={() =>
        void openExternalGoogleMaps(location.latitude, location.longitude)
      }
      style={({ pressed }) => [styles.locationCard, pressed && styles.pressed]}
    >
      <View style={styles.locationMapWrap}>
        <View style={styles.locationMapPreview}>
          <Ionicons
            name="map-outline"
            size={26}
            color={isOwn ? "rgba(255,255,255,0.9)" : theme.colors.accent}
          />
          <Text
            style={[
              styles.locationMapPreviewLabel,
              isOwn && styles.locationMapPreviewLabelOwn,
            ]}
          >
            Open in Google Maps
          </Text>
        </View>
      </View>

      <View style={styles.locationMeta}>
        <Ionicons
          name="location"
          size={14}
          color={isOwn ? theme.colors.white : theme.colors.accent}
        />
        <View style={styles.locationText}>
          <Text
            numberOfLines={1}
            style={[styles.locationTitle, isOwn && styles.locationTitleOwn]}
          >
            {location.label}
          </Text>
          {location.address ? (
            <Text
              numberOfLines={2}
              style={[
                styles.locationAddress,
                isOwn && styles.locationAddressOwn,
              ]}
            >
              {location.address}
            </Text>
          ) : null}
        </View>
        <Ionicons
          name="open-outline"
          size={16}
          color={isOwn ? "rgba(255,255,255,0.8)" : theme.colors.textMuted}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: 6,
    marginBottom: 4,
  },
  rowOwn: {
    alignSelf: "flex-end",
  },
  rowOther: {
    alignSelf: "flex-start",
  },
  // Selection must not change padding/margin/borderWidth — on Android those
  // reflows (with overflow:hidden on the bubble) can collapse Text to blank.
  rowSelected: {
    backgroundColor: "rgba(29,155,240,0.12)",
    borderRadius: 16,
  },
  spacer: {
    width: 24,
  },
  bubble: {
    maxWidth: "78%",
    borderRadius: 18,
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 4,
    overflow: "hidden",
  },
  bubbleLocation: {
    paddingHorizontal: 0,
    paddingTop: 0,
    paddingBottom: 6,
    backgroundColor: theme.colors.backgroundElevated,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  bubbleLocationOwn: {
    paddingHorizontal: 0,
    paddingTop: 0,
    paddingBottom: 6,
    backgroundColor: theme.colors.accent,
    borderWidth: 0,
    ...theme.shadows.glow,
  },
  bubbleMediaOnly: {
    backgroundColor: "transparent",
    paddingHorizontal: 0,
    paddingVertical: 0,
  },
  bubbleOwn: {
    backgroundColor: theme.colors.accent,
    borderBottomRightRadius: 6,
    ...theme.shadows.glow,
  },
  bubbleOther: {
    backgroundColor: theme.colors.backgroundElevated,
    borderBottomLeftRadius: 6,
  },
  bubbleOtherBorder: {
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  bubbleSelected: {
    // Color-only highlight; avoid borderWidth toggles that reflow bubble text.
    backgroundColor: "rgba(29,155,240,0.92)",
  },
  bubbleDeleted: {
    borderBottomRightRadius: 10,
    borderBottomLeftRadius: 10,
  },
  bubbleDeletedOwn: {
    backgroundColor: "rgba(29,155,240,0.55)",
  },
  bubbleDeletedOther: {
    backgroundColor: theme.colors.surfaceAlt,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  deletedText: {
    ...theme.typeScale.body,
    fontStyle: "italic",
    color: theme.colors.textSecondary,
  },
  deletedTextOwn: {
    color: "rgba(255,255,255,0.82)",
  },
  messageText: {
    fontSize: 14,
    lineHeight: 19,
    color: theme.colors.text,
  },
  messageTextOwn: {
    color: theme.colors.white,
  },
  media: {
    width: 200,
    height: 220,
    borderRadius: 14,
    backgroundColor: theme.colors.surfaceAlt,
  },
  videoCard: {
    width: 200,
    height: 160,
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: theme.colors.surfaceAlt,
  },
  videoPreview: {
    width: "100%",
    height: "100%",
  },
  videoOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.28)",
  },
  playButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.55)",
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.85)",
  },
  documentCard: {
    width: 210,
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.xs,
    borderRadius: 12,
    paddingHorizontal: theme.spacing.xs,
    paddingVertical: theme.spacing.xs,
  },
  documentCardOwn: {
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  documentCardOther: {
    backgroundColor: theme.colors.surfaceAlt,
  },
  documentIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  documentIconWrapOwn: {
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  documentIconWrapOther: {
    backgroundColor: theme.colors.accentSoft,
  },
  documentText: {
    flex: 1,
    gap: 2,
  },
  documentName: {
    fontSize: 13,
    lineHeight: 17,
    fontWeight: "600",
    color: theme.colors.text,
  },
  documentNameOwn: {
    color: theme.colors.white,
  },
  documentHint: {
    fontSize: 11,
    lineHeight: 14,
    color: theme.colors.textMuted,
  },
  documentHintOwn: {
    color: "rgba(255,255,255,0.72)",
  },
  locationCard: {
    width: 210,
    overflow: "hidden",
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
  },
  locationMapWrap: {
    height: 96,
    backgroundColor: theme.colors.surfaceAlt,
  },
  locationMapPreview: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing.xs,
    backgroundColor: "rgba(29,155,240,0.08)",
  },
  locationMapPreviewLabel: {
    fontSize: 11,
    lineHeight: 14,
    color: theme.colors.accent,
    fontWeight: "600",
  },
  locationMapPreviewLabelOwn: {
    color: "rgba(255,255,255,0.9)",
  },
  locationMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.xs,
    paddingHorizontal: theme.spacing.sm,
    paddingTop: theme.spacing.sm,
  },
  locationText: {
    flex: 1,
    gap: 2,
  },
  locationTitle: {
    fontSize: 13,
    lineHeight: 17,
    fontWeight: "600",
    color: theme.colors.text,
  },
  locationTitleOwn: {
    color: theme.colors.white,
  },
  locationAddress: {
    fontSize: 11,
    lineHeight: 14,
    color: theme.colors.textSecondary,
  },
  locationAddressOwn: {
    color: "rgba(255,255,255,0.82)",
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    alignSelf: "flex-end",
    gap: 2,
    paddingHorizontal: 2,
  },
  timestamp: {
    fontSize: 10,
    lineHeight: 13,
    color: theme.colors.textMuted,
  },
  timestampOwn: {
    color: "rgba(255,255,255,0.8)",
  },
  pressed: {
    opacity: 0.88,
  },
});

export const MessageBubble = memo(MessageBubbleComponent);
