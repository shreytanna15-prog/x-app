import { Ionicons } from "@expo/vector-icons";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

import { theme } from "@/constants/theme";
import { useSafeBottomInset } from "@/hooks/use-safe-bottom-inset";

type ChatMessageDeleteModalProps = {
  visible: boolean;
  deleting?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/** Compact delete confirmation sheet (delete for everyone). */
export function ChatMessageDeleteModal({
  visible,
  deleting = false,
  onConfirm,
  onCancel,
}: ChatMessageDeleteModalProps) {
  const bottomPad = useSafeBottomInset(theme.spacing.sm);

  function handleRequestClose() {
    if (!deleting) {
      onCancel();
    }
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleRequestClose}
    >
      {/*
        Same Android hit model as ChatMessageActionsSheet: flex dismiss region
        above the sheet — never a full-screen overlay wrapping/covering the dimmer.
      */}
      <View style={styles.root}>
        <TouchableOpacity
          style={styles.dismissRegion}
          activeOpacity={1}
          disabled={deleting}
          onPress={handleRequestClose}
          accessibilityRole="button"
          accessibilityLabel="Dismiss delete confirmation"
        />

        <View
          style={[styles.sheet, { paddingBottom: bottomPad }]}
          collapsable={false}
        >
          <View style={styles.handle} />

          <View style={styles.header}>
            <View style={styles.iconWrap}>
              <Ionicons
                name="trash-outline"
                size={22}
                color={theme.colors.danger}
              />
            </View>
            <Text style={styles.title}>Delete this message for everyone?</Text>
            <Text style={styles.body}>
              It will be removed from this chat for you and the other person.
              This cannot be undone.
            </Text>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Confirm delete for everyone"
            disabled={deleting}
            onPress={onConfirm}
            style={({ pressed }) => [
              styles.deleteButton,
              pressed && !deleting && styles.pressed,
              deleting && styles.disabled,
            ]}
          >
            {deleting ? (
              <ActivityIndicator size="small" color={theme.colors.white} />
            ) : (
              <Text style={styles.deleteLabel}>Delete</Text>
            )}
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cancel delete"
            disabled={deleting}
            onPress={onCancel}
            style={({ pressed }) => [
              styles.cancelButton,
              pressed && !deleting && styles.pressed,
              deleting && styles.disabled,
            ]}
          >
            <Text style={styles.cancelLabel}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: theme.colors.overlay,
  },
  dismissRegion: {
    flex: 1,
    width: "100%",
  },
  sheet: {
    backgroundColor: theme.colors.backgroundElevated,
    borderTopLeftRadius: theme.radius.xl,
    borderTopRightRadius: theme.radius.xl,
    paddingTop: theme.spacing.sm,
    paddingHorizontal: theme.spacing.lg,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.06)",
    gap: theme.spacing.md,
  },
  handle: {
    width: 42,
    height: 5,
    backgroundColor: theme.colors.borderStrong,
    borderRadius: 3,
    alignSelf: "center",
  },
  header: {
    alignItems: "center",
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.sm,
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(244,33,46,0.14)",
  },
  title: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
    textAlign: "center",
  },
  body: {
    ...theme.typeScale.subhead,
    color: theme.colors.textMuted,
    textAlign: "center",
  },
  deleteButton: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.danger,
  },
  deleteLabel: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.white,
  },
  cancelButton: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  cancelLabel: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.textSecondary,
  },
  pressed: {
    opacity: 0.78,
  },
  disabled: {
    opacity: 0.45,
  },
});
