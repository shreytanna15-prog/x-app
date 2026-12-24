import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useRef } from "react";
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Avatar } from "@/components/avatar";
import { theme } from "@/constants/theme";
import type { EnrichedVoiceCall } from "@/types/voice-call";

type Props = {
  call: EnrichedVoiceCall;
  onAnswer: () => void;
  onDecline: () => void;
  isAnswering?: boolean;
  isDeclining?: boolean;
};

export function IncomingCallOverlay({
  call,
  onAnswer,
  onDecline,
  isAnswering = false,
  isDeclining = false,
}: Props) {
  const slideAnim = useRef(new Animated.Value(-200)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    // Slide in from top
    Animated.spring(slideAnim, {
      toValue: 0,
      tension: 50,
      friction: 8,
      useNativeDriver: true,
    }).start();

    // Pulse animation for the answer button
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.15,
          duration: 800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 800,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    ).start();
  }, [slideAnim, pulseAnim]);

  return (
    <Animated.View
      style={[styles.container, { transform: [{ translateY: slideAnim }] }]}
    >
      <View style={styles.card}>
        <View style={styles.callerInfo}>
          <View style={styles.avatarWrap}>
            <Avatar
              uri={call.caller_avatar_path ?? ""}
              label={call.caller_name}
              size={56}
            />
          </View>
          <View style={styles.callerText}>
            <Text style={styles.callerName} numberOfLines={1}>
              {call.caller_name}
            </Text>
            <View style={styles.subtitleRow}>
              <Ionicons name="call" size={14} color={theme.colors.success} />
              <Text style={styles.callLabel}>Incoming voice call...</Text>
            </View>
          </View>
        </View>

        <View style={styles.actionsRow}>
          <View style={styles.actionItem}>
            <Pressable
              onPress={onDecline}
              disabled={isDeclining || isAnswering}
              style={({ pressed }) => [
                styles.actionCircle,
                styles.declineCircle,
                pressed && styles.pressed,
                isDeclining && styles.disabled,
              ]}
            >
              <Ionicons name="close" size={32} color={theme.colors.white} />
            </Pressable>
            <Text style={styles.actionLabel}>Decline</Text>
          </View>

          <View style={styles.actionItem}>
            <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
              <Pressable
                onPress={onAnswer}
                disabled={isAnswering || isDeclining}
                style={({ pressed }) => [
                  styles.actionCircle,
                  styles.answerCircle,
                  pressed && styles.pressed,
                  isAnswering && styles.disabled,
                ]}
              >
                <Ionicons name="call" size={28} color={theme.colors.white} />
              </Pressable>
            </Animated.View>
            <Text style={styles.actionLabel}>Answer</Text>
          </View>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 9999,
    paddingHorizontal: theme.spacing.lg,
    paddingTop: 65,
  },
  card: {
    backgroundColor: "rgba(22, 24, 28, 0.95)",
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.1)",
    padding: theme.spacing.lg,
    // Deep premium shadow
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 24,
    elevation: 20,
  },
  callerInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.md,
    marginBottom: theme.spacing.xl,
  },
  avatarWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    borderColor: "rgba(255, 255, 255, 0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  callerText: {
    flex: 1,
    gap: 4,
  },
  callerName: {
    ...theme.typeScale.titleSm,
    color: theme.colors.text,
  },
  subtitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  callLabel: {
    ...theme.typeScale.body,
    color: theme.colors.success,
  },
  actionsRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    paddingHorizontal: theme.spacing.md,
  },
  actionItem: {
    alignItems: "center",
    gap: 8,
  },
  actionCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  declineCircle: {
    backgroundColor: theme.colors.danger,
    shadowColor: theme.colors.danger,
    shadowOpacity: 0.25,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 12,
    elevation: 6,
  },
  answerCircle: {
    backgroundColor: theme.colors.success,
    shadowColor: theme.colors.success,
    shadowOpacity: 0.4,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 12,
    elevation: 6,
  },
  actionLabel: {
    ...theme.typeScale.subhead,
    color: theme.colors.textSecondary,
    fontWeight: "500",
  },
  pressed: {
    opacity: 0.8,
  },
  disabled: {
    opacity: 0.5,
  },
});
