import type { Session, User } from "@supabase/supabase-js";
import type { PropsWithChildren } from "react";
import {
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import { configureAuthSession } from "@/lib/auth-session";
import { getErrorMessage } from "@/lib/error-message";
import { getPhoneLast4 } from "@/lib/phone";
import { getSupabaseSetupMessage, supabase } from "@/lib/supabase";
import { AuthContext } from "@/providers/auth-context";
import type { AuthProfile, SignUpPayload } from "@/types/messaging";

async function fetchProfile(userId: string) {
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "id, full_name, username, phone_number, phone_last4, avatar_path, bio, created_at, updated_at",
    )
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return (data as AuthProfile | null) ?? null;
}

function sanitizeUsername(
  value: string | null | undefined,
  fallbackId: string,
) {
  const normalized = value?.toLowerCase().replace(/[^a-z0-9_]+/g, "") ?? "";
  return normalized || `user_${fallbackId.replace(/-/g, "").slice(0, 8)}`;
}

async function getSignUpConflictMessage(username: string, phoneNumber?: string) {
  const [
    { data: usernameProfile, error: usernameError },
    phoneRes,
  ] = await Promise.all([
    supabase
      .from("profiles")
      .select("id")
      .eq("username", username)
      .maybeSingle(),
    phoneNumber
      ? supabase
          .from("profiles")
          .select("id")
          .eq("phone_number", phoneNumber)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (usernameError) {
    throw new Error(getErrorMessage(usernameError));
  }

  if (phoneRes?.error) {
    throw new Error(getErrorMessage(phoneRes.error));
  }

  if (usernameProfile) {
    return "That username is already taken. Try another one.";
  }

  if (phoneRes?.data) {
    return "That phone number is already linked to an account. Sign in instead.";
  }

  return null;
}

async function ensureProfile(user: User) {
  const metadata = user.user_metadata ?? {};
  const emailHandle = user.email?.split("@")[0]?.trim();
  const fullName =
    typeof metadata.full_name === "string" && metadata.full_name.trim()
      ? metadata.full_name.trim()
      : emailHandle || "New user";
  const username = sanitizeUsername(
    typeof metadata.username === "string" ? metadata.username : emailHandle,
    user.id,
  );
  const phoneNumber =
    typeof metadata.phone_number === "string" && metadata.phone_number.trim()
      ? metadata.phone_number.trim()
      : user.phone?.trim() || "";
  const bio =
    typeof metadata.bio === "string" && metadata.bio.trim()
      ? metadata.bio.trim()
      : null;

  const { error } = await supabase.from("profiles").upsert({
    id: user.id,
    full_name: fullName,
    username,
    phone_number: phoneNumber,
    phone_last4: phoneNumber ? getPhoneLast4(phoneNumber) : "",
    bio,
  });

  if (error) {
    throw error;
  }

  return fetchProfile(user.id);
}

export function SupabaseAuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<AuthProfile | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [setupIssue, setSetupIssue] = useState<string | null>(null);

  const loadProfile = useCallback(async (user: User | null) => {
    if (!user) {
      setProfile(null);
      setSetupIssue(null);
      return;
    }

    try {
      let nextProfile = await fetchProfile(user.id);

      if (!nextProfile) {
        nextProfile = await ensureProfile(user);
      }

      setProfile(nextProfile);
      setSetupIssue(null);
    } catch (error) {
      const setupMessage = getSupabaseSetupMessage(error);

      if (setupMessage) {
        console.warn(setupMessage);
        setSetupIssue(setupMessage);
      } else {
        console.warn("Failed to load profile", error);
        setSetupIssue(null);
      }

      setProfile(null);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    const bootstrap = async () => {
      try {
        const {
          data: { session: currentSession },
        } = await supabase.auth.getSession();

        if (!isMounted) {
          return;
        }

        setSession(currentSession);
        await loadProfile(currentSession?.user ?? null);
      } finally {
        if (isMounted) {
          setInitializing(false);
        }
      }
    };

    void bootstrap();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      startTransition(() => {
        void loadProfile(nextSession?.user ?? null);
      });
      setInitializing(false);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [loadProfile]);

  useEffect(() => {
    configureAuthSession({
      getAccessToken: async () => {
        const {
          data: { session: currentSession },
        } = await supabase.auth.getSession();
        return currentSession?.access_token ?? null;
      },
      getUserId: () => profile?.id ?? session?.user?.id ?? null,
    });
  }, [profile?.id, session?.user?.id]);

  async function signIn(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      throw new Error(getErrorMessage(error));
    }
  }

  async function signUp(payload: SignUpPayload) {
    const normalizedUsername = sanitizeUsername(
      payload.username,
      payload.email,
    );
    const normalizedPhoneNumber = payload.phoneNumber?.trim() || "";

    const conflictMessage = await getSignUpConflictMessage(
      normalizedUsername,
      normalizedPhoneNumber || undefined,
    );

    if (conflictMessage) {
      throw new Error(conflictMessage);
    }

    const { data, error } = await supabase.auth.signUp({
      email: payload.email,
      password: payload.password,
      options: {
        data: {
          full_name: payload.fullName,
          username: normalizedUsername,
          phone_number: normalizedPhoneNumber,
        },
      },
    });

    if (error) {
      if (error.message === "Database error saving new user") {
        const retryConflictMessage = await getSignUpConflictMessage(
          normalizedUsername,
          normalizedPhoneNumber || undefined,
        );

        if (retryConflictMessage) {
          throw new Error(retryConflictMessage);
        }
      }

      throw new Error(getErrorMessage(error));
    }

    // If session was not immediately returned (e.g. Supabase email confirm setting), sign in directly
    if (!data.session) {
      try {
        await supabase.auth.signInWithPassword({
          email: payload.email,
          password: payload.password,
        });
      } catch {
        // Continue with user flow
      }
    }

    if (data.user) {
      const { error: profileError } = await supabase.from("profiles").upsert({
        id: data.user.id,
        full_name: payload.fullName,
        username: normalizedUsername,
        phone_number: normalizedPhoneNumber,
        phone_last4: normalizedPhoneNumber ? getPhoneLast4(normalizedPhoneNumber) : "",
      });

      if (profileError) {
        console.warn("Profile upsert warning:", profileError);
      }
    }
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      throw error;
    }
  }

  const refreshProfile = useCallback(async () => {
    await loadProfile(session?.user ?? null);
  }, [loadProfile, session?.user]);

  const authSession = useMemo(
    () =>
      session?.user
        ? {
            user: {
              id: session.user.id,
            },
          }
        : null,
    [session],
  );

  const value = useMemo(
    () => ({
      session: authSession,
      profile,
      initializing,
      setupIssue,
      signIn,
      signUp,
      signOut,
      refreshProfile,
    }),
    [authSession, initializing, profile, refreshProfile, setupIssue],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
