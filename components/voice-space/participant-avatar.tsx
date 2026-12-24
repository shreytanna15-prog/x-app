import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Image } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withSequence,
  withTiming,
  Easing,
} from 'react-native-reanimated';

import { theme } from '@/constants/theme';
import type { ParticipantRole } from '@/types/voice-space';

type Props = {
  userId: string;
  fullName: string;
  username: string;
  avatarPath: string | null;
  role: ParticipantRole;
  isMuted: boolean;
  handRaised: boolean;
  amplitude: number; // 0–1
  size?: number;
};

const AVATAR_SIZE = 64;

export function ParticipantAvatar({
  fullName,
  avatarPath,
  role,
  isMuted,
  handRaised,
  amplitude,
  size = AVATAR_SIZE,
}: Props) {
  const ringScale = useSharedValue(1);
  const ringOpacity = useSharedValue(0);
  const isSpeaking = amplitude > 0.05 && !isMuted;

  // Animate ring when speaking
  useEffect(() => {
    if (isSpeaking) {
      const intensity = 0.1 + amplitude * 0.25;
      ringOpacity.value = withTiming(0.9, { duration: 100 });
      ringScale.value = withRepeat(
        withSequence(
          withTiming(1 + intensity, { duration: 300, easing: Easing.out(Easing.ease) }),
          withTiming(1, { duration: 300, easing: Easing.in(Easing.ease) })
        ),
        -1,
        true
      );
    } else {
      ringOpacity.value = withTiming(0, { duration: 200 });
      ringScale.value = withTiming(1, { duration: 200 });
    }
  }, [isSpeaking, amplitude]);

  const ringStyle = useAnimatedStyle(() => ({
    transform: [{ scale: ringScale.value }],
    opacity: ringOpacity.value,
  }));

  const initials = fullName
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const roleBadge = role === 'host' ? '🎙' : role === 'speaker' ? '🔊' : null;

  return (
    <View style={styles.wrapper}>
      {/* Speaking ring */}
      <Animated.View
        style={[
          styles.ring,
          ringStyle,
          {
            width: size + 12,
            height: size + 12,
            borderRadius: (size + 12) / 2,
          },
        ]}
      />

      {/* Avatar */}
      <View style={[styles.avatarContainer, { width: size, height: size, borderRadius: size / 2 }]}>
        {avatarPath ? (
          <Image
            source={{ uri: avatarPath }}
            style={[styles.avatarImage, { width: size, height: size, borderRadius: size / 2 }]}
          />
        ) : (
          <View
            style={[
              styles.avatarFallback,
              { width: size, height: size, borderRadius: size / 2 },
            ]}
          >
            <Text style={[styles.initials, { fontSize: size * 0.33 }]}>{initials}</Text>
          </View>
        )}

        {/* Mute overlay */}
        {isMuted && (
          <View style={styles.muteOverlay}>
            <Text style={styles.muteIcon}>🔇</Text>
          </View>
        )}
      </View>

      {/* Role badge */}
      {roleBadge && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{roleBadge}</Text>
        </View>
      )}

      {/* Hand raised */}
      {handRaised && (
        <View style={[styles.badge, styles.handBadge]}>
          <Text style={styles.badgeText}>✋</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    padding: 8,
  },
  ring: {
    position: 'absolute',
    borderWidth: 2.5,
    borderColor: theme.colors.accent,
    backgroundColor: 'transparent',
  },
  avatarContainer: {
    overflow: 'hidden',
    position: 'relative',
  },
  avatarImage: {
    resizeMode: 'cover',
  },
  avatarFallback: {
    backgroundColor: theme.colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    color: theme.colors.text,
    fontWeight: '700',
  },
  muteOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
  muteIcon: {
    fontSize: 16,
  },
  badge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    backgroundColor: theme.colors.background,
    borderRadius: 12,
    paddingHorizontal: 3,
    paddingVertical: 1,
  },
  handBadge: {
    bottom: 2,
    left: 2,
    right: undefined,
  },
  badgeText: {
    fontSize: 12,
  },
});
