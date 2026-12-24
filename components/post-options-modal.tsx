import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableWithoutFeedback,
  View,
} from "react-native";

import { theme } from "@/constants/theme";
import { togglePostHate } from "@/lib/posts";
import type { Post } from "@/types/posts";

type PostOptionsModalProps = {
  visible: boolean;
  post: Post;
  onClose: () => void;
  onHateToggled?: (hated: boolean) => void;
};

export function PostOptionsModal({
  visible,
  post,
  onClose,
  onHateToggled,
}: PostOptionsModalProps) {
  const [loading, setLoading] = useState(false);
  const isHated = Boolean(post.hated);

  const handleToggleHate = async () => {
    if (loading) return;

    setLoading(true);
    try {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      const result = await togglePostHate(post.id);

      onClose();
      if (onHateToggled) {
        onHateToggled(result.hated);
      }

      Alert.alert(
        result.hated ? "Hate post recorded" : "Hate post removed",
        result.hated
          ? "This post has been recorded as a hate post in the database."
          : "Removed hate record for this post from the database.",
      );
    } catch (error) {
      Alert.alert(
        "Action failed",
        error instanceof Error ? error.message : "Unable to record hate post.",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={loading ? undefined : onClose}>
        <View style={styles.backdrop} />
      </TouchableWithoutFeedback>

      <View style={styles.sheetWrap} pointerEvents="box-none">
        <View style={styles.sheet}>
          {/* Sheet Handle */}
          <View style={styles.handle} />

          {/* Post Snippet Info */}
          <View style={styles.postSnippet}>
            <Text numberOfLines={1} style={styles.snippetAuthor}>
              Post by {post.author?.name ?? "User"}
            </Text>
            {post.content ? (
              <Text numberOfLines={2} style={styles.snippetContent}>
                "{post.content}"
              </Text>
            ) : null}
          </View>

          {/* Options List */}
          <View style={styles.optionsList}>
            <Pressable
              onPress={handleToggleHate}
              disabled={loading}
              style={({ pressed }) => [
                styles.optionItem,
                pressed && styles.optionItemPressed,
              ]}
            >
              <View
                style={[
                  styles.optionIconWrap,
                  isHated && styles.optionIconWrapHated,
                ]}
              >
                {loading ? (
                  <ActivityIndicator size="small" color={theme.colors.danger} />
                ) : (
                  <Ionicons
                    name={isHated ? "heart-dislike" : "heart-dislike-outline"}
                    size={22}
                    color={theme.colors.danger}
                  />
                )}
              </View>

              <View style={styles.optionTextWrap}>
                <Text style={styles.optionTitleDanger}>
                  {isHated ? "Remove from hate posts" : "Hate post"}
                </Text>
                <Text style={styles.optionSubtitle}>
                  {isHated
                    ? "Currently marked as hated in database"
                    : "Store this post as hated content in database"}
                </Text>
              </View>

              {isHated ? (
                <Ionicons
                  name="checkmark-circle"
                  size={18}
                  color={theme.colors.danger}
                />
              ) : null}
            </Pressable>
          </View>

          {/* Cancel Button */}
          <Pressable
            onPress={onClose}
            disabled={loading}
            style={({ pressed }) => [
              styles.cancelButton,
              pressed && styles.cancelButtonPressed,
            ]}
          >
            <Text style={styles.cancelButtonText}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: theme.colors.overlay,
  },
  sheetWrap: {
    flex: 1,
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: theme.colors.surface,
    borderTopLeftRadius: theme.radius.xl,
    borderTopRightRadius: theme.radius.xl,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.xl,
    paddingHorizontal: theme.spacing.md,
    gap: theme.spacing.md,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: theme.colors.borderStrong,
    alignSelf: "center",
    marginBottom: theme.spacing.xs,
  },
  postSnippet: {
    paddingHorizontal: theme.spacing.sm,
    paddingBottom: theme.spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
    gap: 3,
  },
  snippetAuthor: {
    ...theme.typeScale.caption,
    color: theme.colors.textSecondary,
    fontWeight: "600",
  },
  snippetContent: {
    ...theme.typeScale.subhead,
    color: theme.colors.textMuted,
    fontStyle: "italic",
  },
  optionsList: {
    gap: theme.spacing.xs,
  },
  optionItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.sm,
    borderRadius: theme.radius.md,
  },
  optionItemPressed: {
    backgroundColor: theme.colors.surfaceAlt,
  },
  optionIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(244, 33, 46, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  optionIconWrapHated: {
    backgroundColor: "rgba(244, 33, 46, 0.22)",
  },
  optionTextWrap: {
    flex: 1,
    gap: 2,
  },
  optionTitleDanger: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.danger,
    fontWeight: "600",
  },
  optionSubtitle: {
    ...theme.typeScale.caption,
    color: theme.colors.textMuted,
  },
  cancelButton: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.surfaceAlt,
    marginTop: theme.spacing.xs,
  },
  cancelButtonPressed: {
    opacity: 0.8,
  },
  cancelButtonText: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
    fontWeight: "600",
  },
});
