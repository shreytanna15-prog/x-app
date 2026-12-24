import { useAuth as useClerkAuth } from "@clerk/expo";
import type { PropsWithChildren } from "react";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { theme } from "@/constants/theme";
import { isAuthSkipped, skipAuthSession } from "@/lib/auth-config";
import { configureAuthSession } from "@/lib/auth-session";
import { isClerkConfigured } from "@/lib/clerk-config";
import { bootstrapSkipAuthProfile } from "@/lib/skip-auth-bootstrap";
import { supabase } from "@/lib/supabase";
import { AuthContext } from "@/providers/auth-context";
import { SupabaseAuthProvider } from "@/providers/supabase-auth-provider";
import type { AuthProfile, SignUpPayload } from "@/types/messaging";

export { useAuthContext } from "@/providers/auth-context";

async function unsupportedEmailSignIn(_email: string, _password: string) {
  throw new Error("Use the phone verification form to sign in.");
}

async function unsupportedEmailSignUp(_payload: SignUpPayload) {
  throw new Error("Use the phone verification form to create an account.");
}

function SkipAuthProvider({ children }: PropsWithChildren) {
  const [profile, setProfile] = useState<AuthProfile | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [setupIssue, setSetupIssue] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        await supabase.auth.signOut({ scope: "local" });
      } catch (_) {}

      const resolvedProfile = await bootstrapSkipAuthProfile();

      if (cancelled) {
        return;
      }

      if (!resolvedProfile) {
        setSetupIssue(
          "Could not load your Supabase profile. Run supabase/skip-auth-dev-migration.sql in the Supabase SQL editor, then restart the app.",
        );
        setProfile(null);
      } else {
        configureAuthSession({
          getAccessToken: async () => null,
          getUserId: () => resolvedProfile.id,
        });
        setProfile(resolvedProfile);
        setSetupIssue(null);
      }

      setInitializing(false);
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const value = useMemo(
    () => ({
      session: profile ? skipAuthSession : null,
      profile,
      initializing,
      setupIssue,
      signIn: unsupportedEmailSignIn,
      signUp: unsupportedEmailSignUp,
      signOut: async () => undefined,
      refreshProfile: async () => {
        const nextProfile = await bootstrapSkipAuthProfile();
        if (nextProfile) {
          configureAuthSession({
            getAccessToken: async () => null,
            getUserId: () => nextProfile.id,
          });
          setProfile(nextProfile);
          setSetupIssue(null);
        }
      },
    }),
    [initializing, profile, setupIssue],
  );

  if (setupIssue) {
    return (
      <View style={styles.loadingState}>
        <Text style={styles.errorTitle}>Setup needed</Text>
        <Text style={styles.setupIssueText}>{setupIssue}</Text>
      </View>
    );
  }

  if (initializing) {
    return (
      <View style={styles.loadingState}>
        <ActivityIndicator size="small" color={theme.colors.accent} />
        <Text style={styles.loadingTitle}>Loading your profile...</Text>
      </View>
    );
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

function UnsignedAuthProvider({ children }: PropsWithChildren) {
  const value = useMemo(
    () => ({
      session: null,
      profile: null,
      initializing: false,
      setupIssue: null,
      signIn: unsupportedEmailSignIn,
      signUp: unsupportedEmailSignUp,
      signOut: async () => undefined,
      refreshProfile: async () => undefined,
    }),
    [],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

function ClerkBackedAuthProvider({ children }: PropsWithChildren) {
  const { isSignedIn, isLoaded } = useClerkAuth();

  if (!isLoaded) {
    return (
      <View style={styles.loadingState}>
        <ActivityIndicator size="small" color={theme.colors.accent} />
        <Text style={styles.loadingTitle}>Restoring your session...</Text>
      </View>
    );
  }

  if (isSignedIn) {
    const { ClerkAuthProvider } =
      require("@/providers/clerk-auth-provider") as typeof import("@/providers/clerk-auth-provider");

    return <ClerkAuthProvider>{children}</ClerkAuthProvider>;
  }

  if (isAuthSkipped) {
    return <SkipAuthProvider>{children}</SkipAuthProvider>;
  }

  return <UnsignedAuthProvider>{children}</UnsignedAuthProvider>;
}

export function AuthProvider({ children }: PropsWithChildren) {
  if (isAuthSkipped) {
    return <SkipAuthProvider>{children}</SkipAuthProvider>;
  }

  if (isClerkConfigured) {
    return <ClerkBackedAuthProvider>{children}</ClerkBackedAuthProvider>;
  }

  return <SupabaseAuthProvider>{children}</SupabaseAuthProvider>;
}

const styles = StyleSheet.create({
  loadingState: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing.xs,
    backgroundColor: theme.colors.background,
    paddingHorizontal: theme.spacing.xl,
  },
  loadingTitle: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
  },
  errorTitle: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.danger,
  },
  setupIssueText: {
    ...theme.typeScale.subhead,
    color: theme.colors.textSecondary,
    textAlign: "center",
  },
});
