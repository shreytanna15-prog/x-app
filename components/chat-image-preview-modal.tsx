import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import type { ImagePickerAsset } from "expo-image-picker";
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

type ChatImagePreviewModalProps = {
  visible: boolean;
  asset: ImagePickerAsset | null;
  onClose: () => void;
  onSend: () => void | Promise<void>;
  onCrop: () => void;
  sending?: boolean;
};

export function ChatImagePreviewModal({
  visible,
  asset,
  onClose,
  onSend,
  onCrop,
  sending = false,
}: ChatImagePreviewModalProps) {
  const insets = useSafeAreaInsets();
  const busy = sending;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <View style={styles.container}>
        <View style={[styles.header, { paddingTop: insets.top + theme.spacing.sm }]}>
          <Pressable
            onPress={onClose}
            disabled={busy}
            style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
          >
            <Ionicons name="close" size={24} color={theme.colors.text} />
          </Pressable>
          <Text style={styles.headerTitle}>Photo preview</Text>
          <View style={styles.headerSpacer} />
        </View>

        <View style={styles.previewArea}>
          {asset ? (
            <Image
              source={asset.uri}
              contentFit="contain"
              style={styles.previewImage}
              transition={120}
            />
          ) : null}
        </View>

        <View
          style={[
            styles.footer,
            { paddingBottom: Math.max(insets.bottom, theme.spacing.lg) },
          ]}
        >
          <Text style={styles.footerHint}>
            Send as-is, or crop to select exactly the area you want.
          </Text>

          <View style={styles.actionsRow}>
            <Pressable
              onPress={onCrop}
              disabled={busy}
              style={({ pressed }) => [
                styles.secondaryButton,
                pressed && styles.pressed,
                busy && styles.disabled,
              ]}
            >
              <Ionicons
                name="crop-outline"
                size={20}
                color={theme.colors.accent}
              />
              <Text style={styles.secondaryLabel}>Crop</Text>
            </Pressable>

            <Pressable
              onPress={() => void onSend()}
              disabled={busy || !asset}
              style={({ pressed }) => [
                styles.primaryButton,
                pressed && styles.pressed,
                busy && styles.disabled,
              ]}
            >
              {sending ? (
                <ActivityIndicator color={theme.colors.white} />
              ) : (
                <>
                  <Ionicons
                    name="paper-plane"
                    size={18}
                    color={theme.colors.white}
                  />
                  <Text style={styles.primaryLabel}>Send photo</Text>
                </>
              )}
            </Pressable>
          </View>
        </View>
      </View>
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
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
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
  previewArea: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: theme.spacing.md,
    backgroundColor: "#050505",
  },
  previewImage: {
    width: "100%",
    height: "100%",
    borderRadius: theme.radius.md,
  },
  footer: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.md,
    gap: theme.spacing.md,
    backgroundColor: theme.colors.backgroundElevated,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.border,
  },
  footerHint: {
    ...theme.typeScale.caption,
    color: theme.colors.textMuted,
    textAlign: "center",
  },
  actionsRow: {
    flexDirection: "row",
    gap: theme.spacing.sm,
  },
  secondaryButton: {
    flex: 1,
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing.xs,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.accentSoft,
    borderWidth: 1,
    borderColor: "rgba(29,155,240,0.28)",
  },
  secondaryLabel: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.accent,
  },
  primaryButton: {
    flex: 1.4,
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing.xs,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.accent,
    ...theme.shadows.glow,
  },
  primaryLabel: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.white,
  },
  pressed: {
    opacity: 0.85,
  },
  disabled: {
    opacity: 0.5,
  },
});
