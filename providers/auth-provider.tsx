import type { PropsWithChildren } from "react";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { theme } from "@/constants/theme";
import { isAuthSkipped, isScreenshotMode, skipAuthSession } from "@/lib/auth-config";
import { configureAuthSession } from "@/lib/auth-session";
import { bootstrapSkipAuthProfile } from "@/lib/skip-auth-bootstrap";
import { supabase } from "@/lib/supabase";
import { screenshotProfile } from "@/mock/screenshot-data";
import { AuthContext } from "@/providers/auth-context";
import { SupabaseAuthProvider } from "@/providers/supabase-auth-provider";
import type { AuthProfile, SignUpPayload } from "@/types/messaging";

export { useAuthContext } from "@/providers/auth-context";

async function unsupportedEmailSignIn(_email: string, _password: string) {
  throw new Error("Sign-in is disabled while EXPO_PUBLIC_SKIP_AUTH is on.");
}

async function unsupportedEmailSignUp(_payload: SignUpPayload) {
  throw new Error("Sign-up is disabled while EXPO_PUBLIC_SKIP_AUTH is on.");
}

async function unsupportedGoogleSignIn() {
  throw new Error("Sign-in is disabled while EXPO_PUBLIC_SKIP_AUTH is on.");
}

async function unsupportedAccountChange() {
  throw new Error("Account changes are disabled while EXPO_PUBLIC_SKIP_AUTH is on.");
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
      } catch {}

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
      needsOnboarding: false,
      signIn: unsupportedEmailSignIn,
      signUp: unsupportedEmailSignUp,
      signInWithGoogle: unsupportedGoogleSignIn,
      completeOnboarding: unsupportedAccountChange,
      updateProfile: unsupportedAccountChange,
      deleteAccount: unsupportedAccountChange,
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

configureScreenshotSession();

function configureScreenshotSession() {
  if (!isScreenshotMode) {
    return;
  }

  configureAuthSession({
    getAccessToken: async () => null,
    getUserId: () => screenshotProfile.id,
  });
}

const screenshotAuthValue = {
  session: { user: { id: screenshotProfile.id, email: "alex@example.com" } },
  profile: screenshotProfile,
  initializing: false,
  setupIssue: null,
  needsOnboarding: false,
  signIn: unsupportedEmailSignIn,
  signUp: unsupportedEmailSignUp,
  signInWithGoogle: unsupportedGoogleSignIn,
  completeOnboarding: unsupportedAccountChange,
  updateProfile: unsupportedAccountChange,
  deleteAccount: unsupportedAccountChange,
  signOut: async () => undefined,
  refreshProfile: async () => undefined,
};

function ScreenshotAuthProvider({ children }: PropsWithChildren) {
  return <AuthContext.Provider value={screenshotAuthValue}>{children}</AuthContext.Provider>;
}

export function AuthProvider({ children }: PropsWithChildren) {
  if (isScreenshotMode) {
    return <ScreenshotAuthProvider>{children}</ScreenshotAuthProvider>;
  }

  if (isAuthSkipped) {
    return <SkipAuthProvider>{children}</SkipAuthProvider>;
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
