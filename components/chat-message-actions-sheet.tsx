import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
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

type SheetStep = "actions" | "confirm";

type ChatMessageActionsSheetProps = {
  visible: boolean;
  canEdit: boolean;
  deleting?: boolean;
  onEdit: () => void;
  onConfirmDelete: () => void;
  onClose: () => void;
};

export function ChatMessageActionsSheet({
  visible,
  canEdit,
  deleting = false,
  onEdit,
  onConfirmDelete,
  onClose,
}: ChatMessageActionsSheetProps) {
  const bottomPad = useSafeBottomInset(theme.spacing.sm);
  const [step, setStep] = useState<SheetStep>("actions");

  useEffect(() => {
    if (!visible) {
      setStep("actions");
    }
  }, [visible]);

  function handleRequestClose() {
    if (deleting) {
      return;
    }
    onClose();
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
        Why prior approaches failed on Android:
        A full-screen sheetWrap (even with pointerEvents="box-none") sits above
        the backdrop sibling and swallows outside taps — they never reach a
        Pressable/TouchableWithoutFeedback behind it; they hit the plain root.

        Fix: column layout — flex dismiss region ABOVE the sheet (same hit model
        as ChatAttachmentSheet, which has no full-screen overlay over the dimmer).
        Sheet is a sibling with intrinsic height, so its taps never hit dismiss.
      */}
      <View style={styles.root}>
        <TouchableOpacity
          style={styles.dismissRegion}
          activeOpacity={1}
          disabled={deleting}
          onPress={handleRequestClose}
          accessibilityRole="button"
          accessibilityLabel="Dismiss message actions"
        />

        <View
          style={[styles.sheet, { paddingBottom: bottomPad }]}
          accessibilityViewIsModal
          // Prevent Android from collapsing this subtree oddly under Modal.
          collapsable={false}
        >
          <View style={styles.handle} />

          {step === "actions" ? (
            <>
              <Text style={styles.heading}>Message</Text>
              <View style={styles.actionList}>
                {canEdit ? (
                  <>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Edit message"
                      disabled={deleting}
                      onPress={() => {
                        onEdit();
                        onClose();
                      }}
                      style={({ pressed }) => [
                        styles.actionRow,
                        pressed && !deleting && styles.actionPressed,
                        deleting && styles.actionDisabled,
                      ]}
                    >
                      <View style={styles.actionIconWrap}>
                        <Ionicons
                          name="create-outline"
                          size={20}
                          color={theme.colors.text}
                        />
                      </View>
                      <Text style={styles.actionLabel}>Edit</Text>
                    </Pressable>
                    <View style={styles.actionDivider} />
                  </>
                ) : null}

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Delete message"
                  disabled={deleting}
                  onPress={() => setStep("confirm")}
                  style={({ pressed }) => [
                    styles.actionRow,
                    pressed && !deleting && styles.actionPressed,
                    deleting && styles.actionDisabled,
                  ]}
                >
                  <View
                    style={[styles.actionIconWrap, styles.actionIconWrapDanger]}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={20}
                      color={theme.colors.danger}
                    />
                  </View>
                  <Text style={[styles.actionLabel, styles.actionLabelDanger]}>
                    Delete
                  </Text>
                </Pressable>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancel"
                disabled={deleting}
                onPress={handleRequestClose}
                style={({ pressed }) => [
                  styles.cancelButton,
                  pressed && !deleting && styles.actionPressed,
                  deleting && styles.actionDisabled,
                ]}
              >
                <Text style={styles.cancelLabel}>Cancel</Text>
              </Pressable>
            </>
          ) : (
            <>
              <View style={styles.confirmHeader}>
                <View style={styles.confirmIconWrap}>
                  <Ionicons
                    name="trash-outline"
                    size={22}
                    color={theme.colors.danger}
                  />
                </View>
                <Text style={styles.confirmTitle}>
                  Delete this message for everyone?
                </Text>
                <Text style={styles.confirmBody}>
                  It will be removed from this chat for you and the other
                  person. This cannot be undone.
                </Text>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Confirm delete for everyone"
                disabled={deleting}
                onPress={onConfirmDelete}
                style={({ pressed }) => [
                  styles.deleteButton,
                  pressed && !deleting && styles.actionPressed,
                  deleting && styles.actionDisabled,
                ]}
              >
                {deleting ? (
                  <ActivityIndicator size="small" color={theme.colors.white} />
                ) : (
                  <Text style={styles.deleteButtonLabel}>Delete</Text>
                )}
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancel delete"
                disabled={deleting}
                onPress={() => {
                  if (!deleting) {
                    setStep("actions");
                  }
                }}
                style={({ pressed }) => [
                  styles.cancelButton,
                  pressed && !deleting && styles.actionPressed,
                  deleting && styles.actionDisabled,
                ]}
              >
                <Text style={styles.cancelLabel}>Cancel</Text>
              </Pressable>
            </>
          )}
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
  /** Occupies all space above the sheet; this is the only outside-tap target. */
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
    marginBottom: theme.spacing.xs,
  },
  heading: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
    textAlign: "center",
  },
  actionList: {
    borderRadius: theme.radius.lg,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    overflow: "hidden",
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.md,
    minHeight: 54,
    paddingHorizontal: theme.spacing.md,
  },
  actionDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: theme.colors.border,
    marginLeft: 58,
  },
  actionIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.surfaceAlt,
  },
  actionIconWrapDanger: {
    backgroundColor: "rgba(244,33,46,0.14)",
  },
  actionLabel: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
  },
  actionLabelDanger: {
    color: theme.colors.danger,
  },
  actionPressed: {
    opacity: 0.78,
  },
  actionDisabled: {
    opacity: 0.45,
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
  confirmHeader: {
    alignItems: "center",
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.sm,
    paddingTop: theme.spacing.xs,
  },
  confirmIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(244,33,46,0.14)",
    marginBottom: 2,
  },
  confirmTitle: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
    textAlign: "center",
  },
  confirmBody: {
    ...theme.typeScale.subhead,
    color: theme.colors.textMuted,
    textAlign: "center",
    maxWidth: 320,
  },
  deleteButton: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.danger,
  },
  deleteButtonLabel: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.white,
  },
});
