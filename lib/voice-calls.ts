import { isScreenshotMode } from "@/lib/auth-config";
import { getAuthUserId } from "@/lib/auth-session";
import { supabase } from "@/lib/supabase";
import type { EnrichedVoiceCall, VoiceCall } from "@/types/voice-call";

// ─── Call Management ───────────────────────────────────────

export async function initiateVoiceCall(calleeId: string): Promise<VoiceCall> {
  const { data, error } = await supabase.rpc("initiate_voice_call", {
    p_callee_id: calleeId,
  });

  if (error) throw new Error(error.message ?? "Failed to initiate call");
  if (!data) throw new Error("Call creation failed");

  // Fetch the created call data
  const { data: callData, error: fetchError } = await supabase
    .from("voice_calls")
    .select("*")
    .eq("id", data)
    .single();

  if (fetchError) throw fetchError;
  return callData as VoiceCall;
}

export async function respondToCall(
  callId: string,
  accept: boolean,
): Promise<void> {
  const { error } = await supabase.rpc("respond_to_voice_call", {
    p_call_id: callId,
    p_accept: accept,
  });

  if (error) throw error;
}

export async function endVoiceCall(callId: string): Promise<void> {
  const { error } = await supabase.rpc("end_voice_call", {
    p_call_id: callId,
  });

  if (error) throw error;
}

export async function markCallMissed(callId: string): Promise<void> {
  const { error } = await supabase.rpc("mark_call_missed", {
    p_call_id: callId,
  });

  if (error) throw error;
}

// ─── Fetching ───────────────────────────────────────────────

export async function fetchCallById(callId: string): Promise<VoiceCall | null> {
  const { data, error } = await supabase
    .from("voice_calls")
    .select("*")
    .eq("id", callId)
    .maybeSingle();

  if (error) throw error;
  return data as VoiceCall | null;
}

export async function fetchIncomingRingingCalls(): Promise<
  EnrichedVoiceCall[]
> {
  const userId = getAuthUserId();

  if (!userId || isScreenshotMode) return [];

  const { data, error } = await supabase
    .from("voice_calls")
    .select(
      `
      *,
      caller_profile:caller_id (full_name, username, avatar_path),
      callee_profile:callee_id (full_name, username, avatar_path)
    `,
    )
    .eq("callee_id", userId)
    .eq("status", "ringing")
    .order("created_at", { ascending: false });

  if (error) throw error;

  return (data ?? []).map((row: any) => ({
    ...row,
    caller_name: row.caller_profile?.full_name ?? "Unknown",
    caller_username: row.caller_profile?.username ?? "",
    caller_avatar_path: row.caller_profile?.avatar_path ?? null,
    callee_name: row.callee_profile?.full_name ?? "Unknown",
    callee_username: row.callee_profile?.username ?? "",
    callee_avatar_path: row.callee_profile?.avatar_path ?? null,
    caller_profile: undefined,
    callee_profile: undefined,
  }));
}

export async function fetchActiveCall(): Promise<VoiceCall | null> {
  const userId = getAuthUserId();

  if (!userId || isScreenshotMode) return null;

  const { data, error } = await supabase
    .from("voice_calls")
    .select("*")
    .or(`caller_id.eq.${userId},callee_id.eq.${userId}`)
    .eq("status", "active")
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data as VoiceCall | null;
}

export async function fetchMissedCalls(): Promise<EnrichedVoiceCall[]> {
  const userId = getAuthUserId();

  if (!userId || isScreenshotMode) return [];

  const { data, error } = await supabase
    .from("voice_calls")
    .select(
      `
      *,
      caller_profile:caller_id (full_name, username, avatar_path),
      callee_profile:callee_id (full_name, username, avatar_path)
    `,
    )
    .eq("callee_id", userId)
    .in("status", ["missed", "declined"])
    .order("created_at", { ascending: false });

  if (error) throw error;

  return (data ?? []).map((row: any) => ({
    ...row,
    caller_name: row.caller_profile?.full_name ?? "Unknown",
    caller_username: row.caller_profile?.username ?? "",
    caller_avatar_path: row.caller_profile?.avatar_path ?? null,
    callee_name: row.callee_profile?.full_name ?? "Unknown",
    callee_username: row.callee_profile?.username ?? "",
    callee_avatar_path: row.callee_profile?.avatar_path ?? null,
    caller_profile: undefined,
    callee_profile: undefined,
  }));
}
