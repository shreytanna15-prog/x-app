import { Ionicons } from "@expo/vector-icons";
import type { StyleProp, TextStyle } from "react-native";
import { StyleSheet } from "react-native";

import { theme } from "@/constants/theme";
import type { MessageDeliveryStatus } from "@/types/messaging";

type MessageStatusIconProps = {
  status: MessageDeliveryStatus;
  tone?: "own" | "other";
  size?: number;
  style?: StyleProp<TextStyle>;
};

const READ_TICK_COLOR = "#53BDEB";

export function MessageStatusIcon({
  status,
  tone = "own",
  size,
  style,
}: MessageStatusIconProps) {
  const neutralColor =
    tone === "own" ? "rgba(255,255,255,0.78)" : theme.colors.textMuted;

  if (status === "sent") {
    return (
      <Ionicons
        name="checkmark"
        size={size ?? 12}
        color={neutralColor}
        style={[styles.single, style]}
      />
    );
  }

  return (
    <Ionicons
      name="checkmark-done"
      size={size ?? 13}
      color={status === "read" ? READ_TICK_COLOR : neutralColor}
      style={[styles.double, style]}
    />
  );
}

const styles = StyleSheet.create({
  single: {
    marginLeft: 4,
  },
  double: {
    marginLeft: 4,
  },
});
