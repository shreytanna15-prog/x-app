import React from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';

import { theme } from '@/constants/theme';
import type { LiveParticipant, ParticipantRole } from '@/types/voice-space';
import { ParticipantAvatar } from './participant-avatar';

type Props = {
  participants: LiveParticipant[];
  myUserId: string;
  myRole: ParticipantRole | null;
  onParticipantPress?: (participant: LiveParticipant) => void;
};

const ROLE_ORDER: ParticipantRole[] = ['host', 'speaker', 'listener'];
const SECTION_LABELS: Record<ParticipantRole, string> = {
  host: 'Host',
  speaker: 'Speakers',
  listener: 'Listeners',
};

export function ParticipantsGrid({ participants, myUserId, myRole, onParticipantPress }: Props) {
  const sections = ROLE_ORDER.map((role) => ({
    role,
    label: SECTION_LABELS[role],
    participants: participants.filter((p) => p.role === role),
  })).filter((s) => s.participants.length > 0);

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      showsVerticalScrollIndicator={false}
    >
      {sections.map(({ role, label, participants: sectionParts }) => (
        <View key={role} style={styles.section}>
          <Text style={styles.sectionLabel}>
            {label} · {sectionParts.length}
          </Text>
          <View style={styles.grid}>
            {sectionParts.map((p) => {
              const canTap = myRole === 'host' && p.user_id !== myUserId;
              return (
                <TouchableOpacity
                  key={p.user_id}
                  style={styles.cell}
                  onPress={() => canTap && onParticipantPress?.(p)}
                  activeOpacity={canTap ? 0.7 : 1}
                  disabled={!canTap}
                >
                  <ParticipantAvatar
                    userId={p.user_id}
                    fullName={p.full_name}
                    username={p.username}
                    avatarPath={p.avatar_path}
                    role={p.role}
                    isMuted={p.is_muted}
                    handRaised={p.hand_raised}
                    amplitude={p.amplitude}
                    size={p.role === 'host' ? 72 : 56}
                  />
                  <Text style={styles.name} numberOfLines={1}>
                    {p.full_name}
                    {p.user_id === myUserId ? ' (You)' : ''}
                  </Text>
                  {p.hand_raised && <Text style={styles.handLabel}>Wants to speak</Text>}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.md,
    paddingBottom: 120, // make room for bottom controls
  },
  section: {
    marginBottom: theme.spacing.xl,
  },
  sectionLabel: {
    ...theme.typeScale.caption,
    color: theme.colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: theme.spacing.sm,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: theme.spacing.md,
  },
  cell: {
    alignItems: 'center',
    width: 80,
  },
  name: {
    ...theme.typeScale.caption,
    color: theme.colors.text,
    marginTop: 4,
    textAlign: 'center',
  },
  handLabel: {
    fontSize: 10,
    color: theme.colors.accent,
    marginTop: 2,
    textAlign: 'center',
  },
});
