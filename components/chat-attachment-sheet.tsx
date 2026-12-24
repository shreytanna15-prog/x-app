import { Ionicons } from "@expo/vector-icons";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { theme } from "@/constants/theme";

export type ChatAttachmentOption = "document" | "location" | "gallery" | "video";

type ChatAttachmentSheetProps = {
  visible: boolean;
  onClose: () => void;
  onSelect: (option: ChatAttachmentOption) => void;
};

const OPTIONS: {
  id: ChatAttachmentOption;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  tint: string;
  background: string;
}[] = [
  {
    id: "document",
    label: "Documents",
    icon: "document-text",
    tint: "#8B5CF6",
    background: "rgba(139,92,246,0.16)",
  },
  {
    id: "location",
    label: "Location",
    icon: "location",
    tint: "#00BA7C",
    background: "rgba(0,186,124,0.16)",
  },
  {
    id: "gallery",
    label: "Gallery",
    icon: "images",
    tint: "#1D9BF0",
    background: "rgba(29,155,240,0.16)",
  },
  {
    id: "video",
    label: "Video",
    icon: "videocam",
    tint: "#F97316",
    background: "rgba(249,115,22,0.16)",
  },
];

export function ChatAttachmentSheet({
  visible,
  onClose,
  onSelect,
}: ChatAttachmentSheetProps) {
  const { bottom } = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={styles.backdrop} />
      </TouchableWithoutFeedback>

      <View style={[styles.sheet, { paddingBottom: Math.max(bottom, 28) }]}>
        <View style={styles.handle} />

        <View style={styles.titleRow}>
          <Text style={styles.title}>Share</Text>
          <Text style={styles.subtitle}>Choose what to attach</Text>
        </View>

        <View style={styles.optionsRow}>
          {OPTIONS.map((option) => (
            <Pressable
              key={option.id}
              onPress={() => {
                onSelect(option.id);
                onClose();
              }}
              style={({ pressed }) => [
                styles.option,
                pressed && styles.optionPressed,
              ]}
            >
              <View
                style={[
                  styles.optionIconWrap,
                  { backgroundColor: option.background },
                ]}
              >
                <Ionicons name={option.icon} size={26} color={option.tint} />
              </View>
              <Text style={styles.optionLabel}>{option.label}</Text>
            </Pressable>
          ))}
        </View>

        <Pressable
          onPress={onClose}
          style={({ pressed }) => [
            styles.cancelButton,
            pressed && styles.optionPressed,
          ]}
        >
          <Text style={styles.cancelLabel}>Cancel</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: theme.colors.overlay,
  },
  sheet: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: theme.colors.backgroundElevated,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: theme.spacing.sm,
    paddingHorizontal: theme.spacing.lg,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.06)",
  },
  handle: {
    width: 42,
    height: 5,
    backgroundColor: theme.colors.borderStrong,
    borderRadius: 3,
    alignSelf: "center",
    marginBottom: theme.spacing.md,
  },
  titleRow: {
    alignItems: "center",
    gap: 4,
    marginBottom: theme.spacing.lg,
  },
  title: {
    ...theme.typeScale.titleSm,
    color: theme.colors.text,
  },
  subtitle: {
    ...theme.typeScale.caption,
    color: theme.colors.textMuted,
  },
  optionsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.lg,
  },
  option: {
    flex: 1,
    alignItems: "center",
    gap: theme.spacing.sm,
  },
  optionPressed: {
    opacity: 0.78,
    transform: [{ scale: 0.97 }],
  },
  optionIconWrap: {
    width: 62,
    height: 62,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  optionLabel: {
    ...theme.typeScale.caption,
    color: theme.colors.text,
    fontWeight: "600",
    textAlign: "center",
  },
  cancelButton: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    marginBottom: theme.spacing.xs,
  },
  cancelLabel: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.textSecondary,
  },
});
