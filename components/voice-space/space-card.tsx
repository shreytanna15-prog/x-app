import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { theme } from '@/constants/theme';
import type { VoiceSpaceWithHost } from '@/types/voice-space';

type Props = {
  space: VoiceSpaceWithHost;
  onJoin: (spaceId: string) => void;
};

export function SpaceCard({ space, onJoin }: Props) {
  const initials = space.host_name
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <View style={styles.card}>
      {/* Live badge */}
      <View style={styles.livePill}>
        <View style={styles.liveDot} />
        <Text style={styles.liveText}>LIVE</Text>
      </View>

      {/* Host + title */}
      <View style={styles.headerRow}>
        {space.host_avatar_path ? (
          <Image source={{ uri: space.host_avatar_path }} style={styles.hostAvatar} />
        ) : (
          <View style={[styles.hostAvatar, styles.avatarFallback]}>
            <Text style={styles.avatarInitials}>{initials}</Text>
          </View>
        )}
        <View style={styles.headerInfo}>
          <Text style={styles.titleText} numberOfLines={2}>
            {space.title}
          </Text>
          <View style={styles.hostMeta}>
            <Text style={styles.hostLabel}>Host: </Text>
            <Text style={styles.hostName}>{space.host_name}</Text>
            <Text style={styles.hostHandle}> @{space.host_username}</Text>
          </View>
        </View>
      </View>

      {/* Footer */}
      <View style={styles.footer}>
        <View style={styles.countRow}>
          <Ionicons name="people" size={14} color={theme.colors.textMuted} />
          <Text style={styles.countText}>{space.participant_count} listening</Text>
        </View>
        <TouchableOpacity
          style={styles.joinBtn}
          onPress={() => onJoin(space.id)}
          accessibilityLabel={`Join ${space.title}`}
        >
          <Ionicons name="headset" size={14} color={theme.colors.text} />
          <Text style={styles.joinText}>Join</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
    gap: theme.spacing.sm,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: theme.colors.danger + '22',
    borderRadius: theme.radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: theme.colors.danger + '66',
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: theme.colors.danger,
  },
  liveText: {
    fontSize: 10,
    fontWeight: '700',
    color: theme.colors.danger,
    letterSpacing: 1,
  },
  headerRow: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
    alignItems: 'flex-start',
  },
  hostAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    resizeMode: 'cover',
  },
  avatarFallback: {
    backgroundColor: theme.colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    color: theme.colors.text,
    fontWeight: '700',
    fontSize: 14,
  },
  headerInfo: {
    flex: 1,
    gap: 4,
  },
  titleText: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
  },
  hostMeta: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  hostLabel: {
    ...theme.typeScale.caption,
    color: theme.colors.textMuted,
  },
  hostName: {
    ...theme.typeScale.caption,
    color: theme.colors.text,
    fontWeight: '600',
  },
  hostHandle: {
    ...theme.typeScale.caption,
    color: theme.colors.textMuted,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  countRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  countText: {
    ...theme.typeScale.caption,
    color: theme.colors.textMuted,
  },
  joinBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.colors.accent,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: theme.radius.pill,
  },
  joinText: {
    ...theme.typeScale.caption,
    color: theme.colors.text,
    fontWeight: '600',
  },
});
