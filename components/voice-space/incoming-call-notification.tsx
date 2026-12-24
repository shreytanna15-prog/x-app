import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { theme } from "@/constants/theme";
import type { EnrichedVoiceCall } from "@/types/voice-call";

type Props = {
  call: EnrichedVoiceCall;
  onAnswer: () => Promise<void>;
  onDecline: () => Promise<void>;
  isLoading?: boolean;
};

export function IncomingCallNotification({
  call,
  onAnswer,
  onDecline,
  isLoading = false,
}: Props) {
  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.title}>Incoming Call</Text>

        {call.caller_avatar_path ? (
          <Image
            source={{ uri: call.caller_avatar_path }}
            style={styles.avatar}
          />
        ) : (
          <View style={[styles.avatar, styles.avatarPlaceholder]}>
            <Ionicons
              name="person-circle"
              size={80}
              color={theme.colors.accent}
            />
          </View>
        )}

        <Text style={styles.callerName}>{call.caller_name}</Text>
        <Text style={styles.callerUsername}>@{call.caller_username}</Text>
      </View>

      <View style={styles.buttonRow}>
        <TouchableOpacity
          style={[styles.button, styles.declineButton]}
          onPress={onDecline}
          disabled={isLoading}
        >
          <Ionicons name="call" size={24} color="white" />
          <Text style={styles.buttonText}>Decline</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.button, styles.answerButton]}
          onPress={onAnswer}
          disabled={isLoading}
        >
          <Ionicons name="call" size={24} color="white" />
          <Text style={styles.buttonText}>Answer</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: theme.colors.background,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
    paddingVertical: 16,
    paddingHorizontal: 16,
  },
  content: {
    alignItems: "center",
    marginBottom: 16,
  },
  title: {
    fontSize: 14,
    color: theme.colors.textSecondary,
    marginBottom: 12,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    marginBottom: 12,
  },
  avatarPlaceholder: {
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: theme.colors.border,
  },
  callerName: {
    fontSize: 18,
    fontWeight: "600",
    color: theme.colors.text,
    marginBottom: 4,
  },
  callerUsername: {
    fontSize: 14,
    color: theme.colors.textSecondary,
  },
  buttonRow: {
    flexDirection: "row",
    gap: 12,
  },
  button: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 8,
    gap: 8,
  },
  answerButton: {
    backgroundColor: theme.colors.accent,
  },
  declineButton: {
    backgroundColor: "#EF4444",
  },
  buttonText: {
    color: "white",
    fontSize: 16,
    fontWeight: "600",
  },
});
