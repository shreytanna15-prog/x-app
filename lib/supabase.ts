import "react-native-url-polyfill/auto";

import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";

import { isAuthSkipped } from "@/lib/auth-config";

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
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

    if (
      message?.includes("onboarded_at") ||
      message?.includes("terms_accepted_at")
    ) {
      return "Run supabase/auth-v1-migration.sql in your Supabase project, then restart the app.";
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

/**
 * Asks Supabase whether an OAuth provider is switched on, so we never open the
 * browser on Supabase's raw JSON "provider is not enabled" error page.
 * Returns null when the answer is unknown (e.g. offline), so callers can still try.
 */
export async function isAuthProviderEnabled(provider: string): Promise<boolean | null> {
  if (!isSupabaseConfigured) {
    return false;
  }

  try {
    const response = await fetch(`${supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: supabaseAnonKey! },
    });

    if (!response.ok) {
      return null;
    }

    const settings = (await response.json()) as { external?: Record<string, boolean> };
    return settings.external?.[provider] === true;
  } catch {
    return null;
  }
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
    auth: {
      flowType: "pkce",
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
