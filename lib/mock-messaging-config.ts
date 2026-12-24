import type { AuthProfile } from "@/types/messaging";

export const isMockMessagingEnabled =
  process.env.EXPO_PUBLIC_MOCK_MESSAGES === "true";

export const MOCK_VIEWER_ID = "local-user";

export const mockAuthProfile: AuthProfile = {
  id: MOCK_VIEWER_ID,
  full_name: "Mock You",
  username: "mockyou",
  phone_number: "",
  phone_last4: "0000",
  avatar_path: null,
  bio: "Playing with in-app mock messaging data.",
  created_at: new Date(0).toISOString(),
  updated_at: new Date(0).toISOString(),
};