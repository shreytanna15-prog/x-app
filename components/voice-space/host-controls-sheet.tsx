import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  TouchableWithoutFeedback,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { theme } from '@/constants/theme';
import type { LiveParticipant } from '@/types/voice-space';
import { ParticipantAvatar } from './participant-avatar';

type Props = {
  participant: LiveParticipant | null;
  visible: boolean;
  onClose: () => void;
  onPromote: (userId: string) => void;
  onDemote: (userId: string) => void;
  onMute: (userId: string) => void;
  onKick: (userId: string) => void;
};

export function HostControlsSheet({
  participant,
  visible,
  onClose,
  onPromote,
  onDemote,
  onMute,
  onKick,
}: Props) {
  if (!participant) return null;

  const isSpeaker = participant.role === 'speaker';
  const isListener = participant.role === 'listener';

  function action(fn: () => void) {
    fn();
    onClose();
  }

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

      <View style={styles.sheet}>
        {/* Handle */}
        <View style={styles.handle} />

        {/* Participant header */}
        <View style={styles.header}>
          <ParticipantAvatar
            userId={participant.user_id}
            fullName={participant.full_name}
            username={participant.username}
            avatarPath={participant.avatar_path}
            role={participant.role}
            isMuted={participant.is_muted}
            handRaised={participant.hand_raised}
            amplitude={0}
            size={52}
          />
          <View style={styles.headerInfo}>
            <Text style={styles.headerName}>{participant.full_name}</Text>
            <Text style={styles.headerUsername}>@{participant.username}</Text>
            <Text style={styles.headerRole}>
              {participant.role.charAt(0).toUpperCase() + participant.role.slice(1)}
            </Text>
          </View>
        </View>

        <View style={styles.divider} />

        {/* Actions */}
        {isListener && (
          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => action(() => onPromote(participant.user_id))}
          >
            <Ionicons name="mic" size={20} color={theme.colors.accent} />
            <Text style={[styles.actionLabel, { color: theme.colors.accent }]}>
              Promote to Speaker
            </Text>
          </TouchableOpacity>
        )}

        {isSpeaker && (
          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => action(() => onDemote(participant.user_id))}
          >
            <Ionicons name="mic-off" size={20} color={theme.colors.textMuted} />
            <Text style={styles.actionLabel}>Move to Listeners</Text>
          </TouchableOpacity>
        )}

        {!participant.is_muted && isSpeaker && (
          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => action(() => onMute(participant.user_id))}
          >
            <Ionicons name="volume-mute" size={20} color={theme.colors.textMuted} />
            <Text style={styles.actionLabel}>Mute</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={styles.actionRow}
          onPress={() => action(() => onKick(participant.user_id))}
        >
          <Ionicons name="person-remove" size={20} color={theme.colors.danger} />
          <Text style={[styles.actionLabel, { color: theme.colors.danger }]}>
            Remove from Space
          </Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.actionRow, styles.cancelRow]} onPress={onClose}>
          <Text style={styles.cancelLabel}>Cancel</Text>
        </TouchableOpacity>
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
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: theme.colors.backgroundElevated,
    borderTopLeftRadius: theme.radius.xl,
    borderTopRightRadius: theme.radius.xl,
    paddingBottom: 36,
  },
  handle: {
    width: 36,
    height: 4,
    backgroundColor: theme.colors.border,
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 12,
    marginBottom: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.md,
    gap: theme.spacing.md,
  },
  headerInfo: {
    flex: 1,
  },
  headerName: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
  },
  headerUsername: {
    ...theme.typeScale.caption,
    color: theme.colors.textMuted,
  },
  headerRole: {
    ...theme.typeScale.caption,
    color: theme.colors.accent,
    marginTop: 2,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: theme.colors.border,
    marginHorizontal: theme.spacing.lg,
    marginBottom: theme.spacing.sm,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    paddingVertical: 16,
    paddingHorizontal: theme.spacing.xl,
  },
  actionLabel: {
    ...theme.typeScale.body,
    color: theme.colors.text,
  },
  cancelRow: {
    justifyContent: 'center',
    marginTop: theme.spacing.xs,
  },
  cancelLabel: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.textMuted,
  },
});
