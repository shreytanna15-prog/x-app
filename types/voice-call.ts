export type CallStatus = "ringing" | "active" | "declined" | "missed" | "ended";

export type VoiceCall = {
  id: string;
  caller_id: string;
  callee_id: string;
  status: CallStatus;
  started_at: string | null;
  ended_at: string | null;
  created_at: string;
  updated_at: string;
};

/** Voice call enriched with profile data – used in UI */
export type EnrichedVoiceCall = VoiceCall & {
  caller_name: string;
  caller_username: string;
  caller_avatar_path: string | null;
  callee_name: string;
  callee_username: string;
  callee_avatar_path: string | null;
};
