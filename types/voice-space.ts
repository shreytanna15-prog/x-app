export type ParticipantRole = 'host' | 'speaker' | 'listener';
export type SpaceStatus = 'live' | 'ended';

export type VoiceSpace = {
  id: string;
  host_id: string;
  title: string;
  status: SpaceStatus;
  is_public: boolean;
  participant_count: number;
  started_at: string;
  ended_at: string | null;
  created_at: string;
  updated_at: string;
};

export type VoiceSpaceParticipant = {
  space_id: string;
  user_id: string;
  role: ParticipantRole;
  is_muted: boolean;
  hand_raised: boolean;
  joined_at: string;
};

/** Participant enriched with profile data – used in UI  */
export type LiveParticipant = VoiceSpaceParticipant & {
  full_name: string;
  username: string;
  avatar_path: string | null;
  /** Amplitude 0–1 from presence, indicates active speaking */
  amplitude: number;
};

export type VoiceSpaceWithHost = VoiceSpace & {
  host_name: string;
  host_username: string;
  host_avatar_path: string | null;
};

/** Presence payload broadcast per user on the realtime channel */
export type SpacePresencePayload = {
  user_id: string;
  amplitude: number;
  is_muted: boolean;
};
