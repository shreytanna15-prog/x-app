import type { Session, User } from "@supabase/supabase-js";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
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
import {
  getSupabaseSetupMessage,
  isAuthProviderEnabled,
  supabase,
} from "@/lib/supabase";
import { getUsernameError, normalizeUsername } from "@/lib/username";
import { AuthContext } from "@/providers/auth-context";
import type {
  AuthProfile,
  OnboardingInput,
  ProfileUpdateInput,
  SignUpPayload,
} from "@/types/messaging";

const PROFILE_COLUMNS =
  "id, full_name, username, phone_number, phone_last4, avatar_path, bio, onboarded_at, terms_accepted_at, created_at, updated_at";

const BIO_MAX_LENGTH = 160;

const USERNAME_TAKEN_MESSAGE = "That username is already taken. Try another one.";

async function fetchProfile(userId: string) {
  const { data, error } = await supabase
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return (data as AuthProfile | null) ?? null;
}

async function isUsernameTaken(username: string, ownProfileId: string) {
  const { data, error } = await supabase
    .from("profiles")
    .select("id")
    .eq("username", username)
    .neq("id", ownProfileId)
    .maybeSingle();

  if (error) {
    throw new Error(getErrorMessage(error));
  }

  return Boolean(data);
}

function isUniqueViolation(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: string }).code === "23505"
  );
}

async function validateProfileFields(
  fullName: string,
  username: string,
  profileId: string,
) {
  const trimmedName = fullName.trim();

  if (!trimmedName) {
    throw new Error("Enter your name.");
  }

  const usernameError = getUsernameError(username);

  if (usernameError) {
    throw new Error(usernameError);
  }

  const normalizedUsername = normalizeUsername(username);

  if (await isUsernameTaken(normalizedUsername, profileId)) {
    throw new Error(USERNAME_TAKEN_MESSAGE);
  }

  return { fullName: trimmedName, username: normalizedUsername };
}

async function ensureProfile(user: User) {
  const metadata = user.user_metadata ?? {};
  const emailHandle = user.email?.split("@")[0]?.trim() ?? "";
  // Email sign-up sets nothing; Google sets full_name and/or name.
  const metadataName =
    typeof metadata.full_name === "string" && metadata.full_name.trim()
      ? metadata.full_name.trim()
      : typeof metadata.name === "string" && metadata.name.trim()
        ? metadata.name.trim()
        : "";
  const fullName = metadataName || emailHandle || "New user";
  const username =
    normalizeUsername(emailHandle) ||
    `user_${user.id.replace(/-/g, "").slice(0, 8)}`;

  // Fallback only: the database trigger normally creates the profile.
  // phone_number is optional; phone_last4/phone_hash are generated columns.
  const { error } = await supabase.from("profiles").upsert({
    id: user.id,
    full_name: fullName,
    username,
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

      // Without a profile the app can't work, so always surface the problem
      // (the root layout shows it with "Try again" and "Sign out").
      console.warn("Failed to load profile", error);
      setSetupIssue(
        setupMessage ?? `Could not load your profile. ${getErrorMessage(error)}`,
      );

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

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      if (/invalid login credentials/i.test(error.message)) {
        throw new Error(
          "Wrong email or password. If you signed up with Google, use Continue with Google.",
        );
      }

      throw new Error(getErrorMessage(error));
    }
  }, []);

  const signUp = useCallback(async (payload: SignUpPayload) => {
    const existingAccountMessage =
      "An account with this email already exists. Sign in, or use Continue with Google if you signed up with Google.";

    const { data, error } = await supabase.auth.signUp({
      email: payload.email,
      password: payload.password,
    });

    if (error) {
      if (/already registered|already exists/i.test(error.message)) {
        throw new Error(existingAccountMessage);
      }

      throw new Error(getErrorMessage(error));
    }

    // Supabase hides existing accounts by returning a user with no identities.
    if (data.user && data.user.identities?.length === 0) {
      throw new Error(existingAccountMessage);
    }

    if (!data.session) {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: payload.email,
        password: payload.password,
      });

      if (signInError) {
        throw new Error(
          "Account created, but we could not sign you in. Please try signing in.",
        );
      }
    }
  }, []);

  const signInWithGoogle = useCallback(async () => {
    const redirectTo = Linking.createURL("auth/callback");

    if ((await isAuthProviderEnabled("google")) === false) {
      throw new Error(
        "Google sign-in isn't available right now. Please use email and password.",
      );
    }

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo, skipBrowserRedirect: true },
    });

    if (error) {
      throw new Error(getErrorMessage(error));
    }

    if (!data?.url) {
      throw new Error("Could not start Google sign-in. Please try again.");
    }

    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);

    if (result.type !== "success") {
      // The user closed the browser; nothing to do.
      return;
    }

    const callbackUrl = new URL(result.url);
    const callbackError =
      callbackUrl.searchParams.get("error_description") ??
      callbackUrl.searchParams.get("error");

    if (callbackError) {
      throw new Error(callbackError);
    }

    const code = callbackUrl.searchParams.get("code");

    if (!code) {
      throw new Error("Google sign-in did not return a login code.");
    }

    const { error: exchangeError } =
      await supabase.auth.exchangeCodeForSession(code);

    if (exchangeError) {
      throw new Error(getErrorMessage(exchangeError));
    }
  }, []);

  const signOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
      throw error;
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    await loadProfile(session?.user ?? null);
  }, [loadProfile, session?.user]);

  const completeOnboarding = useCallback(
    async (input: OnboardingInput) => {
      const user = session?.user;

      if (!user) {
        throw new Error("You need to be signed in to continue.");
      }

      const fields = await validateProfileFields(
        input.fullName,
        input.username,
        user.id,
      );
      const now = new Date().toISOString();

      const { error } = await supabase
        .from("profiles")
        .update({
          full_name: fields.fullName,
          username: fields.username,
          onboarded_at: now,
          terms_accepted_at: now,
        })
        .eq("id", user.id);

      if (error) {
        throw new Error(
          isUniqueViolation(error) ? USERNAME_TAKEN_MESSAGE : getErrorMessage(error),
        );
      }

      await loadProfile(user);
    },
    [loadProfile, session?.user],
  );

  const updateProfile = useCallback(
    async (input: ProfileUpdateInput) => {
      const user = session?.user;

      if (!user) {
        throw new Error("You need to be signed in to continue.");
      }

      const fields = await validateProfileFields(
        input.fullName,
        input.username,
        user.id,
      );
      const bio = input.bio?.trim() ?? "";

      if (bio.length > BIO_MAX_LENGTH) {
        throw new Error(`Bio must be ${BIO_MAX_LENGTH} characters or less.`);
      }

      const { error } = await supabase
        .from("profiles")
        .update({
          full_name: fields.fullName,
          username: fields.username,
          bio: bio || null,
        })
        .eq("id", user.id);

      if (error) {
        throw new Error(
          isUniqueViolation(error) ? USERNAME_TAKEN_MESSAGE : getErrorMessage(error),
        );
      }

      await loadProfile(user);
    },
    [loadProfile, session?.user],
  );

  const deleteAccount = useCallback(async () => {
    const {
      data: { session: currentSession },
    } = await supabase.auth.getSession();

    if (!currentSession) {
      throw new Error("You need to be signed in to delete your account.");
    }

    const { error } = await supabase.functions.invoke("delete-account", {
      method: "POST",
      headers: { Authorization: `Bearer ${currentSession.access_token}` },
    });

    if (error) {
      let message = getErrorMessage(error);

      try {
        const context = (error as { context?: Response }).context;
        const body = (await context?.json()) as { error?: string } | undefined;
        if (body?.error) {
          message = body.error;
        }
      } catch {
        // Keep the generic message.
      }

      throw new Error(message);
    }

    // The user no longer exists on the server, so only clear the local session.
    await supabase.auth.signOut({ scope: "local" });
  }, []);

  const authSession = useMemo(
    () =>
      session?.user
        ? {
            user: {
              id: session.user.id,
              email: session.user.email ?? null,
              providers: Array.isArray(session.user.app_metadata?.providers)
                ? (session.user.app_metadata.providers as string[])
                : session.user.app_metadata?.provider
                  ? [String(session.user.app_metadata.provider)]
                  : [],
            },
          }
        : null,
    [session],
  );

  const needsOnboarding = Boolean(authSession && profile && !profile.onboarded_at);

  const value = useMemo(
    () => ({
      session: authSession,
      profile,
      initializing,
      setupIssue,
      needsOnboarding,
      signIn,
      signUp,
      signInWithGoogle,
      signOut,
      refreshProfile,
      completeOnboarding,
      updateProfile,
      deleteAccount,
    }),
    [
      authSession,
      completeOnboarding,
      deleteAccount,
      initializing,
      needsOnboarding,
      profile,
      refreshProfile,
      setupIssue,
      signIn,
      signInWithGoogle,
      signOut,
      signUp,
      updateProfile,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
