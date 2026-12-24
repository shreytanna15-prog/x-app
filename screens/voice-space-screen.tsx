import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    Alert,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomControls } from '@/components/voice-space/bottom-controls';
import { HostControlsSheet } from '@/components/voice-space/host-controls-sheet';
import { ParticipantsGrid } from '@/components/voice-space/participants-grid';
import { theme } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { useLiveKitVoice } from '@/hooks/use-livekit-voice';
import { useVoiceSpace } from '@/hooks/use-voice-space';
import type { LiveParticipant } from '@/types/voice-space';

type Props = {
  spaceId: string;
};

export default function VoiceSpaceScreen({ spaceId }: Props) {
  const { top } = useSafeAreaInsets();
  const router = useRouter();
  const { profile } = useAuth();

  const [selectedParticipant, setSelectedParticipant] = useState<LiveParticipant | null>(null);
  const [hostSheetVisible, setHostSheetVisible] = useState(false);
  const spaceEndedShown = useRef(false);

  // ── Space state (Supabase – roles, presence, hand-raise) ──
  const {
    participants,
    spaceStatus,
    spaceTitle,
    myRole,
    isMuted,
    handRaised,
    isLoading,
    error,
    mute,
    unmute,
    raiseHand,
    lowerHand,
    promote,
    demote,
    kick,
    muteUser,
    handleLeave,
    handleEndSpace,
  } = useVoiceSpace({
    spaceId,
    myUserId: profile?.id ?? '',
    myAmplitude: 0,
  });

  // ── LiveKit WebRTC audio ───────────────────────────────────
  const canSpeak = myRole === 'host' || myRole === 'speaker';

  const liveKit = useLiveKitVoice({
    spaceId,
    startMuted: !canSpeak || isMuted,
  });

  // Connect to LiveKit once we know our role and the space is live
  useEffect(() => {
    if (isLoading || spaceStatus !== 'live') return;
    if (!liveKit.isConnected && !liveKit.isConnecting) {
      void liveKit.connect();
    }
  }, [isLoading, spaceStatus]);

  // Keep LiveKit mic in sync with Supabase mute state and role
  useEffect(() => {
    if (!liveKit.isConnected) return;
    if (!canSpeak || isMuted) {
      void liveKit.mute();
    } else {
      void liveKit.unmute();
    }
  }, [isMuted, canSpeak, liveKit.isConnected]);

  // ── Space ended handler ───────────────────────────────────
  useEffect(() => {
    if (spaceStatus === 'ended' && !spaceEndedShown.current) {
      spaceEndedShown.current = true;
      void liveKit.disconnect();
      Alert.alert(
        'Space Ended',
        'The host has ended this Voice Space.',
        [{ text: 'OK', onPress: () => router.back() }],
        { cancelable: false }
      );
    }
  }, [spaceStatus, router]);

  // ── Kicked handler ─────────────────────────────────────────
  useEffect(() => {
    if (!profile?.id) return;
    const stillPresent = participants.some((p) => p.user_id === profile.id);
    if (!isLoading && !stillPresent && spaceStatus === 'live' && !spaceEndedShown.current) {
      spaceEndedShown.current = true;
      void liveKit.disconnect();
      Alert.alert(
        'Removed',
        'You have been removed from this Space.',
        [{ text: 'OK', onPress: () => router.back() }],
        { cancelable: false }
      );
    }
  }, [participants, profile?.id, isLoading, spaceStatus]);

  // ── Actions ────────────────────────────────────────────────
  const handleMuteToggle = useCallback(async () => {
    try {
      if (isMuted) {
        await unmute(); // updates Supabase → triggers LiveKit sync via effect above
      } else {
        await mute();
      }
    } catch (err: any) {
      Alert.alert('Error', err?.message ?? 'Could not toggle mute');
    }
  }, [isMuted, mute, unmute]);

  const handleRaiseHand = useCallback(async () => {
    try {
      if (handRaised) {
        await lowerHand();
      } else {
        await raiseHand();
      }
    } catch (err: any) {
      Alert.alert('Error', err?.message ?? 'Could not update hand raise');
    }
  }, [handRaised, raiseHand, lowerHand]);

  const handleLeaveConfirm = useCallback(() => {
    Alert.alert(
      'Leave Space',
      myRole === 'host'
        ? 'Leaving will end the space for everyone. Continue?'
        : 'Are you sure you want to leave?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: myRole === 'host' ? 'End Space' : 'Leave',
          style: 'destructive',
          onPress: async () => {
            await liveKit.disconnect();
            await handleLeave();
            router.back();
          },
        },
      ]
    );
  }, [myRole, handleLeave, liveKit, router]);

  const handleEndConfirm = useCallback(() => {
    Alert.alert(
      'End Space',
      'This will end the space for all participants.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'End for Everyone',
          style: 'destructive',
          onPress: async () => {
            await liveKit.disconnect();
            await handleEndSpace();
            router.back();
          },
        },
      ]
    );
  }, [handleEndSpace, liveKit, router]);

  const handleParticipantPress = useCallback((p: LiveParticipant) => {
    setSelectedParticipant(p);
    setHostSheetVisible(true);
  }, []);

  const onHostAction = useCallback(
    (action: 'promote' | 'demote' | 'mute' | 'kick', userId: string) =>
      async () => {
        try {
          if (action === 'promote') await promote(userId);
          else if (action === 'demote') await demote(userId);
          else if (action === 'mute') await muteUser(userId);
          else if (action === 'kick') await kick(userId);
        } catch (err: any) {
          Alert.alert('Error', err?.message ?? `Failed to ${action} participant`);
        }
        setHostSheetVisible(false);
        setSelectedParticipant(null);
      },
    [promote, demote, muteUser, kick]
  );

  // ── Loading / Error states ─────────────────────────────────
  if (isLoading) {
    return (
      <View style={[styles.container, styles.centered, { paddingTop: top }]}>
        <Ionicons name="radio" size={40} color={theme.colors.accent} />
        <Text style={styles.loadingText}>Joining space…</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.container, styles.centered, { paddingTop: top }]}>
        <Ionicons name="alert-circle-outline" size={40} color={theme.colors.danger} />
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backBtnText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: top }]}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={styles.livePill}>
            <View style={styles.liveDot} />
            <Text style={styles.liveText}>LIVE</Text>
          </View>
          <Text style={styles.title} numberOfLines={1}>
            {spaceTitle}
          </Text>
          <Text style={styles.count}>{participants.length} in space</Text>
        </View>
        <TouchableOpacity
          onPress={handleLeaveConfirm}
          style={styles.headerClose}
          accessibilityLabel="Leave space"
        >
          <Ionicons name="close" size={22} color={theme.colors.textMuted} />
        </TouchableOpacity>
      </View>

      {/* Participants */}
      <ParticipantsGrid
        participants={participants}
        myUserId={profile?.id ?? ''}
        myRole={myRole}
        onParticipantPress={handleParticipantPress}
      />

      {/* Bottom controls */}
      <BottomControls
        myRole={myRole}
        isMuted={isMuted}
        handRaised={handRaised}
        micPermissionDenied={false}
        onMuteToggle={handleMuteToggle}
        onRaiseHand={handleRaiseHand}
        onLeave={handleLeaveConfirm}
        onEndSpace={handleEndConfirm}
      />

      {/* Host controls sheet */}
      <HostControlsSheet
        participant={selectedParticipant}
        visible={hostSheetVisible}
        onClose={() => {
          setHostSheetVisible(false);
          setSelectedParticipant(null);
        }}
        onPromote={(uid) => void onHostAction('promote', uid)()}
        onDemote={(uid) => void onHostAction('demote', uid)()}
        onMute={(uid) => void onHostAction('mute', uid)()}
        onKick={(uid) => void onHostAction('kick', uid)()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.xl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border,
  },
  headerLeft: {
    flex: 1,
    gap: 3,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    backgroundColor: theme.colors.danger + '22',
    borderRadius: theme.radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: theme.colors.danger + '66',
    marginBottom: 2,
  },
  liveDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: theme.colors.danger,
  },
  liveText: {
    fontSize: 9,
    fontWeight: '800',
    color: theme.colors.danger,
    letterSpacing: 1,
  },
  title: {
    ...theme.typeScale.titleSm,
    color: theme.colors.text,
  },
  count: {
    ...theme.typeScale.caption,
    color: theme.colors.textMuted,
  },
  headerClose: {
    padding: 4,
    marginTop: 2,
  },
  loadingText: {
    ...theme.typeScale.subhead,
    color: theme.colors.textMuted,
    marginTop: theme.spacing.xs,
  },
  errorText: {
    ...theme.typeScale.subhead,
    color: theme.colors.danger,
    textAlign: 'center',
  },
  backBtn: {
    marginTop: theme.spacing.md,
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radius.md,
  },
  backBtnText: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
  },
});
