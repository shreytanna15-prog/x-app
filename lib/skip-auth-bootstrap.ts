import { isAuthSkipped } from "@/lib/auth-config";
import { supabase } from "@/lib/supabase";
import type { AuthProfile } from "@/types/messaging";

const requestedProfileId = process.env.EXPO_PUBLIC_DEV_PROFILE_ID ?? null;

export async function bootstrapSkipAuthProfile(): Promise<AuthProfile | null> {
  if (!isAuthSkipped) {
    return null;
  }

  const { data, error } = await supabase.rpc("resolve_skip_auth_profile", {
    p_requested_profile_id: requestedProfileId,
  });

  if (!error && data) {
    return data as AuthProfile;
  }

  if (error) {
    console.warn(
      "[skip-auth] resolve_skip_auth_profile failed — run supabase/skip-auth-dev-migration.sql in your Supabase project:",
      error.message,
    );
  }

  if (requestedProfileId) {
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select(
        "id, full_name, username, phone_number, phone_last4, avatar_path, bio, created_at, updated_at",
      )
      .eq("id", requestedProfileId)
      .maybeSingle();

    if (!profileError && profile) {
      return profile as AuthProfile;
    }
  }

  const { data: profiles, error: listError } = await supabase
    .from("profiles")
    .select(
      "id, full_name, username, phone_number, phone_last4, avatar_path, bio, created_at, updated_at",
    )
    .order("created_at", { ascending: true })
    .limit(1);

  if (listError || !profiles?.length) {
    console.warn(
      "[skip-auth] Unable to load a real profile. Apply skip-auth-dev-migration.sql in Supabase.",
      listError?.message,
    );
    return null;
  }

  return profiles[0] as AuthProfile;
}
