import { useAuth as useClerkAuth, useUser } from "@clerk/expo";
import type { PropsWithChildren } from "react";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import { AuthContext } from "@/providers/auth-context";
import { configureAuthSession } from "@/lib/auth-session";
import { getClerkSetupMessage } from "@/lib/clerk-config";
import { getPhoneLast4 } from "@/lib/phone";
import { getSupabaseSetupMessage, supabase } from "@/lib/supabase";
import type { AuthProfile } from "@/types/messaging";

function sanitizeUsername(
  value: string | null | undefined,
  fallbackId: string,
) {
  const normalized = value?.toLowerCase().replace(/[^a-z0-9_]+/g, "") ?? "";
  return normalized || `user_${fallbackId.replace(/[^a-z0-9_]/g, "").slice(0, 8)}`;
}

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

async function fetchProfileByClerkOrPhone(
  clerkUserId: string,
  phoneNumber: string | null,
) {
  const { data: byClerk, error: clerkError } = await supabase
    .from("profiles")
    .select(
      "id, full_name, username, phone_number, phone_last4, avatar_path, bio, created_at, updated_at",
    )
    .eq("clerk_user_id", clerkUserId)
    .maybeSingle();

  if (clerkError) {
    throw clerkError;
  }

  if (byClerk) {
    return byClerk as AuthProfile;
  }

  if (!phoneNumber) {
    return null;
  }

  const { data: byPhone, error: phoneError } = await supabase
    .from("profiles")
    .select(
      "id, full_name, username, phone_number, phone_last4, avatar_path, bio, created_at, updated_at",
    )
    .eq("phone_number", phoneNumber)
    .maybeSingle();

  if (phoneError) {
    throw phoneError;
  }

  return (byPhone as AuthProfile | null) ?? null;
}

async function upsertClerkProfile(input: {
  clerkUserId: string;
  fullName: string;
  username: string;
  phoneNumber: string;
}) {
  const { data, error } = await supabase.rpc("upsert_clerk_profile", {
    p_clerk_user_id: input.clerkUserId,
    p_full_name: input.fullName,
    p_username: input.username,
    p_phone_number: input.phoneNumber,
  });

  if (error) {
    throw error;
  }

  return fetchProfile(data as string);
}

export function ClerkAuthProvider({ children }: PropsWithChildren) {
  const { isSignedIn, isLoaded, getToken, userId: clerkUserId, signOut } =
    useClerkAuth();
  const { user } = useUser();
  const [profile, setProfile] = useState<AuthProfile | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [setupIssue, setSetupIssue] = useState<string | null>(null);

  const syncProfile = useCallback(async () => {
    if (!isSignedIn || !user || !clerkUserId) {
      setProfile(null);
      setSetupIssue(null);
      return;
    }

    const clerkSetupMessage = getClerkSetupMessage();
    const supabaseSetupMessage = getSupabaseSetupMessage();

    if (clerkSetupMessage || supabaseSetupMessage) {
      setSetupIssue(clerkSetupMessage ?? supabaseSetupMessage);
      setProfile(null);
      return;
    }

    try {
      const phoneNumber =
        user.primaryPhoneNumber?.phoneNumber ??
        user.phoneNumbers[0]?.phoneNumber ??
        null;
      const fullName =
        [user.firstName, user.lastName].filter(Boolean).join(" ").trim() ||
        user.username ||
        "New user";
      const username = sanitizeUsername(
        user.username ??
          (typeof user.unsafeMetadata?.username === "string"
            ? user.unsafeMetadata.username
            : undefined),
        clerkUserId,
      );

      let nextProfile = await fetchProfileByClerkOrPhone(
        clerkUserId,
        phoneNumber,
      );

      if (!nextProfile && phoneNumber) {
        nextProfile = await upsertClerkProfile({
          clerkUserId,
          fullName,
          username,
          phoneNumber,
        });
      }

      if (!nextProfile) {
        throw new Error(
          "Your account is missing a verified phone number. Add one in Clerk to continue.",
        );
      }

      if (
        phoneNumber &&
        (!nextProfile.phone_last4 || nextProfile.phone_number !== phoneNumber)
      ) {
        await supabase
          .from("profiles")
          .update({
            phone_number: phoneNumber,
            phone_last4: getPhoneLast4(phoneNumber),
          })
          .eq("id", nextProfile.id);
        nextProfile = (await fetchProfile(nextProfile.id)) ?? nextProfile;
      }

      setProfile(nextProfile);
      setSetupIssue(null);
    } catch (error) {
      const supabaseSetupMessage = getSupabaseSetupMessage(error);
      setSetupIssue(
        supabaseSetupMessage ??
          (error instanceof Error
            ? error.message
            : "Unable to load your profile."),
      );
      setProfile(null);
    }
  }, [clerkUserId, isSignedIn, user]);

  useEffect(() => {
    configureAuthSession({
      getAccessToken: async () => {
        if (!isSignedIn) {
          return null;
        }

        return (
          (await getToken({ template: "supabase" })) ??
          (await getToken()) ??
          null
        );
      },
      getUserId: () => profile?.id ?? null,
    });
  }, [getToken, isSignedIn, profile?.id]);

  useEffect(() => {
    if (!isLoaded) {
      return;
    }

    setInitializing(true);
    void syncProfile().finally(() => {
      setInitializing(false);
    });
  }, [isLoaded, syncProfile]);

  const handleSignOut = useCallback(async () => {
    await signOut();
    setProfile(null);
    setSetupIssue(null);
  }, [signOut]);

  const refreshProfile = useCallback(async () => {
    await syncProfile();
  }, [syncProfile]);

  const session = useMemo(
    () =>
      isSignedIn && clerkUserId
        ? {
            user: {
              id: clerkUserId,
            },
          }
        : null,
    [clerkUserId, isSignedIn],
  );

  const value = useMemo(
    () => ({
      session,
      profile,
      initializing: !isLoaded || initializing,
      setupIssue,
      signIn: async () => {
        throw new Error("Use the phone verification form to sign in.");
      },
      signUp: async () => {
        throw new Error("Use the phone verification form to create an account.");
      },
      signOut: handleSignOut,
      refreshProfile,
    }),
    [
      handleSignOut,
      initializing,
      isLoaded,
      profile,
      refreshProfile,
      session,
      setupIssue,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
