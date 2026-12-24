import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useState } from "react";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { theme } from "@/constants/theme";
import type { Post } from "@/types/posts";

type RepostModalProps = {
  visible: boolean;
  post: Post;
  onClose: () => void;
  onRepost: (comment: string) => Promise<void>;
};

export function RepostModal({ visible, post, onClose, onRepost }: RepostModalProps) {
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleRepost(withComment: boolean) {
    if (submitting) return;

    const trimmed = comment.trim();
    if (withComment && !trimmed) return;

    setSubmitting(true);
    try {
      void Haptics.selectionAsync();
      await onRepost(withComment ? trimmed : "");
      setComment("");
      onClose();
    } catch {
      // parent handles errors
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.header}>
          <Text style={styles.title}>Repost</Text>
          <Pressable onPress={onClose} hitSlop={12} style={styles.closeButton}>
            <Ionicons name="close" size={24} color={theme.colors.text} />
          </Pressable>
        </View>

        <View style={styles.contentArea}>
          <TextInput
            value={comment}
            onChangeText={setComment}
            placeholder="Add a comment (optional)"
            placeholderTextColor={theme.colors.textMuted}
            style={styles.commentInput}
            multiline
            maxLength={280}
            editable={!submitting}
          />

          <View style={styles.postPreview}>
            <View style={styles.postPreviewHeader}>
              <Text numberOfLines={1} style={styles.postAuthor}>
                {post.author?.name ?? "Unknown"}
              </Text>
              <Text style={styles.postTimestamp}>{post.timestamp}</Text>
            </View>
            {post.content ? (
              <Text numberOfLines={3} style={styles.postContent}>
                {post.content}
              </Text>
            ) : null}
            {post.image ? (
              <Image
                source={{ uri: post.image }}
                style={styles.postImage}
              />
            ) : null}
          </View>
        </View>

        <View style={styles.footer}>
          <Pressable
            onPress={() => void handleRepost(false)}
            disabled={submitting}
            style={({ pressed }) => [
              styles.repostButton,
              pressed && styles.buttonPressed,
              submitting && styles.buttonDisabled,
            ]}
          >
            {submitting ? (
              <ActivityIndicator size="small" color={theme.colors.white} />
            ) : (
              <>
                <Ionicons name="repeat" size={18} color={theme.colors.white} />
                <Text style={styles.repostButtonText}>Repost</Text>
              </>
            )}
          </Pressable>

          <Pressable
            onPress={() => void handleRepost(true)}
            disabled={submitting || !comment.trim()}
            style={({ pressed }) => [
              styles.quoteButton,
              pressed && styles.buttonPressed,
              (submitting || !comment.trim()) && styles.buttonDisabled,
            ]}
          >
            <Ionicons
              name="chatbubble-outline"
              size={18}
              color={comment.trim() ? theme.colors.accent : theme.colors.textMuted}
            />
            <Text
              style={[
                styles.quoteButtonText,
                comment.trim() && styles.quoteButtonTextActive,
              ]}
            >
              Quote
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.lg,
    paddingBottom: theme.spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
  },
  title: {
    ...theme.typeScale.titleSm,
    color: theme.colors.text,
  },
  closeButton: {
    padding: 4,
  },
  contentArea: {
    flex: 1,
    padding: theme.spacing.md,
  },
  commentInput: {
    ...theme.typeScale.body,
    color: theme.colors.text,
    minHeight: 80,
    maxHeight: 160,
    textAlignVertical: "top",
    padding: theme.spacing.md,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: theme.spacing.md,
  },
  postPreview: {
    padding: theme.spacing.md,
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  postPreviewHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.sm,
    marginBottom: 4,
  },
  postAuthor: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
  },
  postTimestamp: {
    ...theme.typeScale.caption,
    color: theme.colors.textMuted,
  },
  postContent: {
    ...theme.typeScale.subhead,
    color: theme.colors.textSecondary,
    marginTop: 4,
  },
  postImage: {
    width: "100%",
    height: 120,
    borderRadius: theme.radius.md,
    marginTop: theme.spacing.sm,
  },
  footer: {
    flexDirection: "row",
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.xl,
    paddingTop: theme.spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.border,
  },
  repostButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing.xs,
    paddingVertical: theme.spacing.md,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.accent,
  },
  repostButtonText: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.white,
  },
  quoteButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing.xs,
    paddingVertical: theme.spacing.md,
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  quoteButtonText: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.textMuted,
  },
  quoteButtonTextActive: {
    color: theme.colors.accent,
  },
  buttonPressed: {
    opacity: 0.82,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
});
