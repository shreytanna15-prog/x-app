import { isScreenshotMode } from '@/lib/auth-config';
import { requireUserId } from '@/lib/auth-session';
import { supabase } from '@/lib/supabase';
import { screenshotSpaces } from '@/mock/screenshot-data';
import type { VoiceSpace, VoiceSpaceParticipant, LiveParticipant } from '@/types/voice-space';

// ─── Space CRUD ───────────────────────────────────────────────

export async function createVoiceSpace(title: string, isPublic = true): Promise<VoiceSpace> {
  const userId = await requireUserId();

  const { data, error } = await supabase
    .from('voice_spaces')
    .insert({ host_id: userId, title: title.trim(), is_public: isPublic })
    .select()
    .single();

  if (error) throw error;

  // Host is also a participant
  await supabase.from('voice_space_participants').insert({
    space_id: data.id,
    user_id: userId,
    role: 'host',
    is_muted: false,
    hand_raised: false,
  });

  return data as VoiceSpace;
}

export async function fetchPublicLiveSpaces(): Promise<
  (VoiceSpace & { host_name: string; host_username: string; host_avatar_path: string | null })[]
> {
  if (isScreenshotMode) {
    return screenshotSpaces;
  }

  const { data, error } = await supabase
    .from('voice_spaces')
    .select(
      `
      *,
      profiles!voice_spaces_host_id_fkey (full_name, username, avatar_path)
    `
    )
    .eq('status', 'live')
    .eq('is_public', true)
    .order('started_at', { ascending: false });

  if (error) throw error;

  return (data ?? []).map((row: any) => ({
    ...row,
    host_name: row.profiles?.full_name ?? 'Unknown',
    host_username: row.profiles?.username ?? '',
    host_avatar_path: row.profiles?.avatar_path ?? null,
    profiles: undefined,
  }));
}

export async function fetchSpaceById(spaceId: string): Promise<VoiceSpace | null> {
  const { data, error } = await supabase
    .from('voice_spaces')
    .select('*')
    .eq('id', spaceId)
    .maybeSingle();

  if (error) throw error;
  return data as VoiceSpace | null;
}

// ─── Participant Actions ─────────────────────────────────────

export async function joinSpace(spaceId: string): Promise<void> {
  const { error } = await supabase.rpc('join_voice_space', { p_space_id: spaceId });
  if (error) throw error;
}

export async function leaveSpace(spaceId: string): Promise<void> {
  const { error } = await supabase.rpc('leave_voice_space', { p_space_id: spaceId });
  if (error) throw error;
}

export async function endSpace(spaceId: string): Promise<void> {
  const { error } = await supabase.rpc('end_voice_space', { p_space_id: spaceId });
  if (error) throw error;
}

export async function muteParticipant(
  spaceId: string,
  userId: string,
  muted: boolean
): Promise<void> {
  const { error } = await supabase
    .from('voice_space_participants')
    .update({ is_muted: muted })
    .eq('space_id', spaceId)
    .eq('user_id', userId);

  if (error) throw error;
}

export async function promoteToSpeaker(spaceId: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from('voice_space_participants')
    .update({ role: 'speaker', is_muted: false })
    .eq('space_id', spaceId)
    .eq('user_id', userId);

  if (error) throw error;
}

export async function demoteToListener(spaceId: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from('voice_space_participants')
    .update({ role: 'listener', is_muted: true, hand_raised: false })
    .eq('space_id', spaceId)
    .eq('user_id', userId);

  if (error) throw error;
}

export async function kickParticipant(spaceId: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from('voice_space_participants')
    .delete()
    .eq('space_id', spaceId)
    .eq('user_id', userId);

  if (error) throw error;
}

export async function updateHandRaise(spaceId: string, raised: boolean): Promise<void> {
  const userId = await requireUserId();

  const { error } = await supabase
    .from('voice_space_participants')
    .update({ hand_raised: raised })
    .eq('space_id', spaceId)
    .eq('user_id', userId);

  if (error) throw error;
}

export async function selfMuteToggle(spaceId: string, muted: boolean): Promise<void> {
  const userId = await requireUserId();
  await muteParticipant(spaceId, userId, muted);
}

// ─── Participant List ─────────────────────────────────────────

export async function fetchParticipantsWithProfiles(spaceId: string): Promise<LiveParticipant[]> {
  const { data, error } = await supabase
    .from('voice_space_participants')
    .select(
      `
      *,
      profiles (full_name, username, avatar_path)
    `
    )
    .eq('space_id', spaceId);

  if (error) throw error;

  return (data ?? []).map((row: any) => ({
    space_id: row.space_id,
    user_id: row.user_id,
    role: row.role,
    is_muted: row.is_muted,
    hand_raised: row.hand_raised,
    joined_at: row.joined_at,
    full_name: row.profiles?.full_name ?? 'Unknown',
    username: row.profiles?.username ?? '',
    avatar_path: row.profiles?.avatar_path ?? null,
    amplitude: 0,
  })) as LiveParticipant[];
}
