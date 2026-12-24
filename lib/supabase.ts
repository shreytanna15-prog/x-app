import "react-native-url-polyfill/auto";

import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";

import { isAuthSkipped } from "@/lib/auth-config";
import { getAuthAccessToken } from "@/lib/auth-session";
import { isClerkConfigured } from "@/lib/clerk-config";

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
// Clerk supplies JWTs via accessToken. Supabase email/password auth needs the
// built-in session instead, so only enable the override for Clerk.
const useClerkAccessToken = isClerkConfigured && !isAuthSkipped;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);
export const supabaseSchemaSetupMessage =
  "Run the SQL in supabase/schema.sql in your Supabase project so profiles, posts, and the required media buckets exist.";

type PostgrestLikeError = {
  code?: string | null;
  message?: string | null;
};

export function isMissingProfilesSchemaError(error: unknown) {
  if (!error || typeof error !== "object") {
    return false;
  }

  const { code, message } = error as PostgrestLikeError;
  return (
    code === "PGRST205" &&
    (message?.includes("'public.profiles'") === true ||
      message?.includes("'public.posts'") === true ||
      message?.includes("'public.post_likes'") === true ||
      message?.includes("'public.post_comments'") === true)
  );
}

export function getSupabaseSetupMessage(error?: unknown) {
  if (!isSupabaseConfigured) {
    return "Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY first so auth can connect.";
  }

  if (error && typeof error === "object") {
    const { message } = error as PostgrestLikeError;

    if (message?.includes("Bucket not found")) {
      return supabaseSchemaSetupMessage;
    }
  }

  if (isMissingProfilesSchemaError(error)) {
    return supabaseSchemaSetupMessage;
  }

  return null;
}

if (!isSupabaseConfigured) {
  console.warn(
    "Supabase env vars are missing. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to enable auth and messaging.",
  );
}

const isReactNativeRuntime =
  typeof navigator !== "undefined" && navigator.product === "ReactNative";
const isBrowserRuntime = typeof window !== "undefined";

const authStorage = isReactNativeRuntime
  ? AsyncStorage
  : isBrowserRuntime
    ? {
        getItem: (key: string) =>
          Promise.resolve(window.localStorage.getItem(key)),
        setItem: (key: string, value: string) => {
          window.localStorage.setItem(key, value);
          return Promise.resolve();
        },
        removeItem: (key: string) => {
          window.localStorage.removeItem(key);
          return Promise.resolve();
        },
      }
    : undefined;

export const supabase = createClient(
  supabaseUrl ?? "https://placeholder.supabase.co",
  supabaseAnonKey ?? "placeholder-anon-key",
  {
    ...(useClerkAccessToken
      ? {
          accessToken: async () => getAuthAccessToken(),
        }
      : {}),
    auth: {
      storage: isAuthSkipped ? undefined : authStorage,
      autoRefreshToken: !isAuthSkipped && (isBrowserRuntime || isReactNativeRuntime),
      persistSession: !isAuthSkipped && Boolean(authStorage),
      detectSessionInUrl: false,
    },
    realtime: {
      params: {
        eventsPerSecond: 10,
      },
    },
  },
);
