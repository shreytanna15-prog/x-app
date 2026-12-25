import { isScreenshotMode } from "@/lib/auth-config";
import { supabase } from "@/lib/supabase";

export const USER_PRESENCE_CHANNEL = "user-presence";

export async function updateUserLastSeen(userId: string) {
  if (isScreenshotMode) {
    return;
  }

  const { error } = await supabase
    .from("profiles")
    .update({ last_seen_at: new Date().toISOString() })
    .eq("id", userId);

  if (error) {
    console.warn("[presence] Failed to update last_seen_at:", error.message);
  }
}
