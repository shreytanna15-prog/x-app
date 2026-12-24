import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { theme } from '@/constants/theme';
import type { ParticipantRole } from '@/types/voice-space';

type Props = {
  myRole: ParticipantRole | null;
  isMuted: boolean;
  handRaised: boolean;
  micPermissionDenied: boolean;
  onMuteToggle: () => void;
  onRaiseHand: () => void;
  onLeave: () => void;
  onEndSpace: () => void;
};

export function BottomControls({
  myRole,
  isMuted,
  handRaised,
  micPermissionDenied,
  onMuteToggle,
  onRaiseHand,
  onLeave,
  onEndSpace,
}: Props) {
  const { bottom } = useSafeAreaInsets();
  const canSpeak = myRole === 'host' || myRole === 'speaker';
  const isHost = myRole === 'host';

  return (
    <View style={[styles.container, { paddingBottom: Math.max(bottom, 20) }]}>
      <View style={styles.row}>
        {/* Mute / Listen */}
        {canSpeak ? (
          <TouchableOpacity
            style={[styles.controlBtn, isMuted ? styles.mutedBtn : styles.activeBtn]}
            onPress={onMuteToggle}
            disabled={micPermissionDenied}
            accessibilityLabel={isMuted ? 'Unmute microphone' : 'Mute microphone'}
          >
            <Ionicons
              name={isMuted ? 'mic-off' : 'mic'}
              size={22}
              color={micPermissionDenied ? theme.colors.textMuted : theme.colors.text}
            />
            <Text style={styles.btnLabel}>{isMuted ? 'Unmute' : 'Mute'}</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.controlBtn, handRaised ? styles.activeHandBtn : styles.inactiveBtn]}
            onPress={onRaiseHand}
            accessibilityLabel={handRaised ? 'Lower hand' : 'Raise hand to speak'}
          >
            <Text style={styles.handEmoji}>{handRaised ? '✋' : '🤚'}</Text>
            <Text style={styles.btnLabel}>{handRaised ? 'Lower Hand' : 'Raise Hand'}</Text>
          </TouchableOpacity>
        )}

        {/* Spacer */}
        <View style={{ flex: 1 }} />

        {/* Leave / End */}
        {isHost ? (
          <TouchableOpacity
            style={[styles.controlBtn, styles.endBtn]}
            onPress={onEndSpace}
            accessibilityLabel="End space for everyone"
          >
            <Ionicons name="stop-circle" size={22} color={theme.colors.text} />
            <Text style={styles.btnLabel}>End</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.controlBtn, styles.leaveBtn]}
            onPress={onLeave}
            accessibilityLabel="Leave voice space"
          >
            <Ionicons name="exit-outline" size={22} color={theme.colors.text} />
            <Text style={styles.btnLabel}>Leave</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Permission denied notice */}
      {micPermissionDenied && canSpeak && (
        <View style={styles.permBanner}>
          <Ionicons name="alert-circle" size={14} color={theme.colors.warning} />
          <Text style={styles.permText}>
            Microphone access denied. Enable it in Settings to speak.
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: theme.colors.backgroundElevated,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: theme.colors.border,
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  controlBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: theme.radius.md,
    paddingVertical: 10,
    paddingHorizontal: 16,
    gap: 4,
    minWidth: 80,
  },
  btnLabel: {
    ...theme.typeScale.caption,
    color: theme.colors.text,
  },
  mutedBtn: {
    backgroundColor: theme.colors.surface,
  },
  activeBtn: {
    backgroundColor: theme.colors.accent,
  },
  inactiveBtn: {
    backgroundColor: theme.colors.surface,
  },
  activeHandBtn: {
    backgroundColor: theme.colors.accentSoft,
    borderWidth: 1,
    borderColor: theme.colors.accent,
  },
  leaveBtn: {
    backgroundColor: theme.colors.danger + '22',
    borderWidth: 1,
    borderColor: theme.colors.danger,
  },
  endBtn: {
    backgroundColor: theme.colors.danger,
  },
  handEmoji: {
    fontSize: 20,
  },
  permBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: theme.spacing.xs,
    paddingHorizontal: 4,
  },
  permText: {
    flex: 1,
    ...theme.typeScale.caption,
    color: theme.colors.warning,
  },
});
