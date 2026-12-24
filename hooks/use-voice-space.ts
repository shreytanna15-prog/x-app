import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';

import { supabase } from '@/lib/supabase';
import {
  fetchParticipantsWithProfiles,
  fetchSpaceById,
  leaveSpace,
  endSpace,
  muteParticipant,
  selfMuteToggle,
  promoteToSpeaker,
  demoteToListener,
  kickParticipant,
  updateHandRaise,
} from '@/lib/voice-spaces';
import type { LiveParticipant, SpacePresencePayload, SpaceStatus } from '@/types/voice-space';

type UseVoiceSpaceOptions = {
  spaceId: string;
  myUserId: string;
  /** Amplitude 0–1 to share via presence (for the talking indicator). */
  myAmplitude?: number;
};

type UseVoiceSpaceResult = {
  participants: LiveParticipant[];
  spaceStatus: SpaceStatus | null;
  spaceTitle: string;
  myRole: 'host' | 'speaker' | 'listener' | null;
  isMuted: boolean;
  handRaised: boolean;
  isLoading: boolean;
  error: string | null;
  mute: () => Promise<void>;
  unmute: () => Promise<void>;
  raiseHand: () => Promise<void>;
  lowerHand: () => Promise<void>;
  promote: (userId: string) => Promise<void>;
  demote: (userId: string) => Promise<void>;
  kick: (userId: string) => Promise<void>;
  muteUser: (userId: string) => Promise<void>;
  handleLeave: () => Promise<void>;
  handleEndSpace: () => Promise<void>;
};

const RECONNECT_DELAY_MS = 2000;

export function useVoiceSpace({
  spaceId,
  myUserId,
  myAmplitude = 0,
}: UseVoiceSpaceOptions): UseVoiceSpaceResult {
  const [participants, setParticipants] = useState<LiveParticipant[]>([]);
  const [spaceStatus, setSpaceStatus] = useState<SpaceStatus | null>(null);
  const [spaceTitle, setSpaceTitle] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const participantDbSub = useRef<RealtimeChannel | null>(null);
  const spaceSub = useRef<RealtimeChannel | null>(null);
  const mountedRef = useRef(true);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Derived state ──────────────────────────────────────────
  const myParticipant = participants.find((p) => p.user_id === myUserId) ?? null;
  const myRole = myParticipant?.role ?? null;
  const isMuted = myParticipant?.is_muted ?? true;
  const handRaised = myParticipant?.hand_raised ?? false;

  // ── Load initial data ──────────────────────────────────────
  const loadData = useCallback(async () => {
    try {
      const [space, parts] = await Promise.all([
        fetchSpaceById(spaceId),
        fetchParticipantsWithProfiles(spaceId),
      ]);

      if (!mountedRef.current) return;

      if (!space) {
        setError('Space not found');
        return;
      }

      setSpaceStatus(space.status as SpaceStatus);
      setSpaceTitle(space.title);
      setParticipants(parts);
      setError(null);
    } catch (err: any) {
      if (mountedRef.current) setError(err?.message ?? 'Failed to load space');
    } finally {
      if (mountedRef.current) setIsLoading(false);
    }
  }, [spaceId]);

  // ── Realtime presence channel (amplitude / mute indicators) ──
  const setupPresenceChannel = useCallback(() => {
    if (channelRef.current) void supabase.removeChannel(channelRef.current);

    const channel = supabase.channel(`voice-space:${spaceId}`, {
      config: { presence: { key: myUserId } },
    });

    channel
      .on('presence', { event: 'sync' }, () => {
        if (!mountedRef.current) return;
        const state = channel.presenceState<SpacePresencePayload>();
        setParticipants((prev) =>
          prev.map((p) => {
            const latest = state[p.user_id]?.[0];
            return latest ? { ...p, amplitude: latest.amplitude } : { ...p, amplitude: 0 };
          })
        );
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({
            user_id: myUserId,
            amplitude: myAmplitude,
            is_muted: isMuted,
          } satisfies SpacePresencePayload);
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          scheduleReconnect();
        }
      });

    channelRef.current = channel;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spaceId, myUserId, isMuted]);

  // Keep presence track up-to-date with amplitude & mute
  useEffect(() => {
    if (!channelRef.current) return;
    void channelRef.current.track({
      user_id: myUserId,
      amplitude: myAmplitude,
      is_muted: isMuted,
    } satisfies SpacePresencePayload);
  }, [myAmplitude, isMuted, myUserId]);

  // ── DB subscriptions ───────────────────────────────────────
  const setupDbSubscriptions = useCallback(() => {
    if (participantDbSub.current) void supabase.removeChannel(participantDbSub.current);

    const partSub = supabase
      .channel(`vsp-db:${spaceId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'voice_space_participants', filter: `space_id=eq.${spaceId}` },
        () => {
          void fetchParticipantsWithProfiles(spaceId).then((parts) => {
            if (mountedRef.current) setParticipants(parts);
          });
        }
      )
      .subscribe();

    participantDbSub.current = partSub;

    if (spaceSub.current) void supabase.removeChannel(spaceSub.current);

    const spSub = supabase
      .channel(`vs-db:${spaceId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'voice_spaces', filter: `id=eq.${spaceId}` },
        ({ new: updated }) => {
          if (!mountedRef.current) return;
          const s = updated as { status?: SpaceStatus; title?: string };
          if (s.status) setSpaceStatus(s.status);
          if (s.title) setSpaceTitle(s.title);
        }
      )
      .subscribe();

    spaceSub.current = spSub;
  }, [spaceId]);

  function scheduleReconnect() {
    if (reconnectTimerRef.current) return;
    reconnectTimerRef.current = setTimeout(() => {
      reconnectTimerRef.current = null;
      if (!mountedRef.current) return;
      setupPresenceChannel();
      setupDbSubscriptions();
    }, RECONNECT_DELAY_MS);
  }

  // ── Boot ───────────────────────────────────────────────────
  useEffect(() => {
    mountedRef.current = true;
    void loadData();
    setupPresenceChannel();
    setupDbSubscriptions();

    return () => {
      mountedRef.current = false;
      if (channelRef.current) void supabase.removeChannel(channelRef.current);
      if (participantDbSub.current) void supabase.removeChannel(participantDbSub.current);
      if (spaceSub.current) void supabase.removeChannel(spaceSub.current);
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spaceId]);

  // ── Actions ────────────────────────────────────────────────
  const mute = useCallback(async () => selfMuteToggle(spaceId, true), [spaceId]);
  const unmute = useCallback(async () => selfMuteToggle(spaceId, false), [spaceId]);
  const raiseHand = useCallback(async () => updateHandRaise(spaceId, true), [spaceId]);
  const lowerHand = useCallback(async () => updateHandRaise(spaceId, false), [spaceId]);
  const promote = useCallback(async (userId: string) => promoteToSpeaker(spaceId, userId), [spaceId]);
  const demote = useCallback(async (userId: string) => demoteToListener(spaceId, userId), [spaceId]);
  const kick = useCallback(async (userId: string) => kickParticipant(spaceId, userId), [spaceId]);
  const muteUser = useCallback(async (userId: string) => muteParticipant(spaceId, userId, true), [spaceId]);
  const handleLeave = useCallback(async () => leaveSpace(spaceId), [spaceId]);
  const handleEndSpace = useCallback(async () => endSpace(spaceId), [spaceId]);

  return {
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
  };
}
