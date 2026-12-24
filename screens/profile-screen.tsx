import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { ScreenShell } from '@/components/screen-shell';
import { theme } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useTabBarSpacing } from '@/hooks/use-tab-bar-spacing';
import { syncDeviceContacts } from '@/lib/messaging';
import { supabase } from '@/lib/supabase';

const joinedFormatter = new Intl.DateTimeFormat(undefined, {
  month: 'long',
  year: 'numeric',
});

export default function ProfileScreen() {
  const { profile, signOut } = useAuth();
  const { contentBottomPadding } = useTabBarSpacing();
  const [followers, setFollowers] = useState(0);
  const [following, setFollowing] = useState(0);
  const [loadingStats, setLoadingStats] = useState(true);
  const [syncingContacts, setSyncingContacts] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadStats = useCallback(async () => {
    if (!profile) {
      setLoadingStats(false);
      return;
    }

    try {
      const [followingResult, followersResult] = await Promise.all([
        supabase
          .from('follows')
          .select('following_id', { count: 'exact', head: true })
          .eq('follower_id', profile.id),
        supabase
          .from('follows')
          .select('follower_id', { count: 'exact', head: true })
          .eq('following_id', profile.id),
      ]);

      if (followingResult.error) {
        throw followingResult.error;
      }

      if (followersResult.error) {
        throw followersResult.error;
      }

      setFollowing(followingResult.count ?? 0);
      setFollowers(followersResult.count ?? 0);
      setFeedback(null);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Unable to load your profile stats.');
    } finally {
      setLoadingStats(false);
    }
  }, [profile]);

  useEffect(() => {
    void loadStats();
  }, [loadStats, profile?.id]);

  async function handleSyncContacts() {
    setSyncingContacts(true);

    try {
      const synced = await syncDeviceContacts();
      setFeedback(
        synced
          ? `Synced ${synced} contacts for matching.`
          : 'Contact sync is connected, but there were no valid phone matches yet.'
      );
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Unable to sync contacts.');
    } finally {
      setSyncingContacts(false);
    }
  }

  async function handleSignOut() {
    setSigningOut(true);

    try {
      await signOut();
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'Unable to sign out right now.');
    } finally {
      setSigningOut(false);
    }
  }

  const joinedLabel = profile?.created_at
    ? `Joined ${joinedFormatter.format(new Date(profile.created_at))}`
    : 'Joined recently';
  const phoneLabel = profile?.phone_last4 ? `Phone ending ${profile.phone_last4}` : 'Phone pending';
  const bio =
    profile?.bio ??
    'Send a direct message to anyone on Erudite.';

  return (
    <ScreenShell edges={['top']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: contentBottomPadding }]}>
        <View style={styles.cover}>
          <View style={styles.coverGlowLarge} />
          <View style={styles.coverGlowSmall} />
          <View style={styles.coverRing} />

          <View style={styles.coverTopRow}>
            <View style={styles.coverBadge}>
              <Ionicons name="sparkles-outline" size={12} color={theme.colors.white} />
              <Text style={styles.coverBadgeLabel}>Profile</Text>
            </View>

            <View style={styles.coverActions}>
              <IconActionButton
                icon="sync-outline"
                onPress={handleSyncContacts}
                disabled={syncingContacts}
                busy={syncingContacts}
                accessibilityLabel="Sync contacts"
              />
              <IconActionButton
                icon="log-out-outline"
                onPress={handleSignOut}
                disabled={signingOut}
                busy={signingOut}
                accessibilityLabel="Sign out"
              />
            </View>
          </View>

        </View>

        <View style={styles.identityCard}>
          <View style={styles.avatarWrap}>
            <View style={styles.avatarRingWrap}>
              <Avatar uri={profile?.avatar_path ?? ''} label={profile?.full_name ?? 'You'} size={64} />
            </View>
          </View>

          <View style={styles.identityContent}>
            <View style={styles.identityHeader}>
              <View style={styles.identityCopy}>
                <View style={styles.nameRow}>
                  <Text style={styles.name}>{profile?.full_name ?? 'Your profile'}</Text>
                  <View style={styles.statusPill}>
                    <Ionicons name="shield-checkmark" size={12} color={theme.colors.accent} />
                    <Text style={styles.statusPillLabel}>Contact-ready</Text>
                  </View>
                </View>
                <Text style={styles.handle}>@{profile?.username ?? 'pending'}</Text>
              </View>
            </View>

            <Text style={styles.bio}>{bio}</Text>

            <View style={styles.metaRow}>
              <MetaPill icon="calendar-outline" label={joinedLabel} />
              <MetaPill icon="call-outline" label={phoneLabel} />
            </View>

            <View style={styles.statsRow}>
              <StatBlock
                label="Following"
                value={loadingStats ? <ActivityIndicator size="small" color={theme.colors.accent} /> : following}
              />
              <StatBlock
                label="Followers"
                value={loadingStats ? <ActivityIndicator size="small" color={theme.colors.accent} /> : followers}
              />
            </View>

            <View style={styles.actionsRow}>
              <Pressable
                onPress={handleSyncContacts}
                disabled={syncingContacts}
                style={({ pressed }) => [
                  styles.primaryButton,
                  syncingContacts && styles.buttonDisabled,
                  pressed && !syncingContacts && styles.pressed,
                ]}>
                {syncingContacts ? (
                  <ActivityIndicator size="small" color={theme.colors.white} />
                ) : (
                  <>
                    <Ionicons name="sync-outline" size={14} color={theme.colors.white} />
                    <Text style={styles.primaryButtonLabel}>Sync contacts</Text>
                  </>
                )}
              </Pressable>

              <Pressable
                onPress={handleSignOut}
                disabled={signingOut}
                style={({ pressed }) => [
                  styles.secondaryButton,
                  signingOut && styles.buttonDisabled,
                  pressed && !signingOut && styles.pressed,
                ]}>
                {signingOut ? (
                  <ActivityIndicator size="small" color={theme.colors.text} />
                ) : (
                  <>
                    <Ionicons name="log-out-outline" size={14} color={theme.colors.text} />
                    <Text style={styles.secondaryButtonLabel}>Sign out</Text>
                  </>
                )}
              </Pressable>
            </View>
          </View>
        </View>

        {feedback ? (
          <View style={styles.feedbackCard}>
            <View style={styles.feedbackHeader}>
              <Ionicons name="notifications-outline" size={16} color={theme.colors.accent} />
              <Text style={styles.feedbackTitle}>Status</Text>
            </View>
            <Text style={styles.feedbackText}>{feedback}</Text>
          </View>
        ) : null}

      </ScrollView>
    </ScreenShell>
  );
}

function IconActionButton({
  accessibilityLabel,
  busy,
  disabled,
  icon,
  onPress,
}: {
  accessibilityLabel: string;
  busy: boolean;
  disabled: boolean;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.coverActionButton,
        disabled && styles.buttonDisabled,
        pressed && !disabled && styles.pressed,
      ]}>
      {busy ? (
        <ActivityIndicator size="small" color={theme.colors.white} />
      ) : (
        <Ionicons name={icon} size={16} color={theme.colors.white} />
      )}
    </Pressable>
  );
}

function MetaPill({ icon, label }: { icon: keyof typeof Ionicons.glyphMap; label: string }) {
  return (
    <View style={styles.metaPill}>
      <Ionicons name={icon} size={12} color={theme.colors.textMuted} />
      <Text style={styles.metaPillLabel}>{label}</Text>
    </View>
  );
}

function StatBlock({ label, value }: { label: string; value: number | string | ReactNode }) {
  return (
    <View style={styles.statBlock}>
      {typeof value === 'number' || typeof value === 'string' ? (
        <Text style={styles.statValue}>{value}</Text>
      ) : (
        value
      )}
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.xs,
    gap: theme.spacing.sm,
  },
  cover: {
    minHeight: 108,
    borderRadius: 22,
    backgroundColor: theme.colors.accent,
    padding: theme.spacing.md,
    overflow: 'hidden',
  },
  coverGlowLarge: {
    position: 'absolute',
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(255,255,255,0.11)',
    top: -70,
    right: -28,
  },
  coverGlowSmall: {
    position: 'absolute',
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: 'rgba(0,0,0,0.16)',
    bottom: -22,
    left: -10,
  },
  coverRing: {
    position: 'absolute',
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 3,
    borderColor: 'rgba(0,0,0,0.75)',
    bottom: -32,
    left: 10,
  },
  coverTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: theme.spacing.sm,
  },
  coverBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: theme.radius.pill,
    backgroundColor: 'rgba(0,0,0,0.18)',
  },
  coverBadgeLabel: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '500',
    color: theme.colors.white,
  },
  coverActions: {
    flexDirection: 'row',
    gap: 6,
  },
  coverActionButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(9,14,20,0.3)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  identityCard: {
    marginTop: -30,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.backgroundElevated,
    overflow: 'visible',
  },
  avatarWrap: {
    paddingLeft: theme.spacing.md,
    marginTop: -32,
  },
  avatarRingWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.background,
    borderWidth: 3,
    borderColor: theme.colors.background,
  },
  identityContent: {
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  identityHeader: {
    marginTop: 2,
  },
  identityCopy: {
    gap: 2,
  },
  nameRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  name: {
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '700',
    letterSpacing: -0.3,
    color: theme.colors.text,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.accentSoft,
  },
  statusPillLabel: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '500',
    color: theme.colors.accent,
  },
  handle: {
    fontSize: 14,
    lineHeight: 18,
    color: theme.colors.textMuted,
  },
  bio: {
    fontSize: 14,
    lineHeight: 19,
    color: theme.colors.text,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  metaPillLabel: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '500',
    color: theme.colors.textSecondary,
  },
  statsRow: {
    flexDirection: 'row',
    gap: theme.spacing.xs,
  },
  statBlock: {
    flex: 1,
    minHeight: 68,
    justifyContent: 'center',
    gap: 4,
    borderRadius: theme.radius.md,
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
  },
  statValue: {
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '700',
    color: theme.colors.text,
  },
  statLabel: {
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '500',
    color: theme.colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: theme.spacing.xs,
  },
  primaryButton: {
    flex: 1,
    minHeight: 40,
    borderRadius: theme.radius.pill,
    backgroundColor: theme.colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
    ...theme.shadows.glow,
  },
  primaryButtonLabel: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '600',
    color: theme.colors.white,
  },
  secondaryButton: {
    flex: 1,
    minHeight: 40,
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  secondaryButtonLabel: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '600',
    color: theme.colors.text,
  },
  feedbackCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.backgroundElevated,
    padding: theme.spacing.sm,
    gap: 4,
  },
  feedbackHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  feedbackTitle: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '600',
    color: theme.colors.text,
  },
  feedbackText: {
    fontSize: 13,
    lineHeight: 18,
    color: theme.colors.textSecondary,
  },
  buttonDisabled: {
    opacity: 0.66,
  },
  pressed: {
    opacity: 0.82,
  },
});
