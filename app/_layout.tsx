import { Stack, ThemeProvider, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { ActivityIndicator, LogBox, Pressable, StyleSheet, Text, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "react-native-reanimated";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { theme, navigationTheme } from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
import { isAuthSkipped, isScreenshotMode } from "@/lib/auth-config";
import { AuthProvider } from "@/providers/auth-provider";
import { PresenceProvider } from "@/providers/presence-provider";

SplashScreen.preventAutoHideAsync();

if (isScreenshotMode) {
  LogBox.ignoreAllLogs();
}

export const unstable_settings = {
  initialRouteName: "(tabs)",
};

function AppNavigation() {
  const router = useRouter();
  const segments = useSegments();
  const {
    initializing,
    session,
    profile,
    setupIssue,
    needsOnboarding,
    refreshProfile,
    signOut,
  } = useAuth();

  useEffect(() => {
    if (initializing) {
      return;
    }

    const firstSegment = segments[0] as string | undefined;
    const onSignInScreen = firstSegment === "sign-in";
    const onOnboardingScreen = firstSegment === "onboarding";

    if (isAuthSkipped || isScreenshotMode) {
      if (onSignInScreen || onOnboardingScreen) {
        router.replace("/(tabs)" as never);
      }
      return;
    }

    if (!session) {
      if (!onSignInScreen) {
        router.replace("/sign-in" as never);
      }
      return;
    }

    if (needsOnboarding) {
      if (!onOnboardingScreen) {
        router.replace("/onboarding" as never);
      }
      return;
    }

    // Signed in but the profile is still loading: wait before leaving sign-in.
    if (!profile) {
      return;
    }

    if (onSignInScreen || onOnboardingScreen) {
      router.replace("/(tabs)" as never);
    }
  }, [initializing, needsOnboarding, profile, router, segments, session]);

  useEffect(() => {
    if (!initializing) {
      void SplashScreen.hideAsync();
    }
  }, [initializing]);

  if (initializing) {
    return (
      <View style={styles.loadingState}>
        <ActivityIndicator size="small" color={theme.colors.accent} />
        <Text style={styles.loadingTitle}>Preparing secure chats...</Text>
        <Text style={styles.loadingBody}>
          Connecting your profile, inbox, and contact matches.
        </Text>
      </View>
    );
  }

  if (session && setupIssue) {
    return (
      <View style={styles.loadingState}>
        <Text style={styles.loadingTitle}>Setup incomplete</Text>
        <Text style={styles.loadingBody}>{setupIssue}</Text>
        <View style={styles.setupActions}>
          <Pressable
            onPress={() => void refreshProfile()}
            style={({ pressed }) => [styles.setupButton, pressed && styles.pressed]}
          >
            <Text style={styles.setupButtonLabel}>Try again</Text>
          </Pressable>
          <Pressable
            onPress={() => void signOut().catch(() => undefined)}
            style={({ pressed }) => [styles.setupButton, pressed && styles.pressed]}
          >
            <Text style={styles.setupButtonLabel}>Sign out</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.colors.background },
        animation: "fade_from_bottom",
      }}
    >
      <Stack.Screen
        name="sign-in"
        options={{ animation: "fade_from_bottom" }}
      />
      <Stack.Screen
        name="onboarding"
        options={{ animation: "fade_from_bottom", gestureEnabled: false }}
      />
      <Stack.Screen name="auth/callback" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen
        name="settings"
        options={{ animation: "slide_from_right" }}
      />
      <Stack.Screen
        name="edit-profile"
        options={{ animation: "slide_from_right" }}
      />
      <Stack.Screen
        name="create-post"
        options={{
          presentation: "modal",
          animation: "slide_from_bottom",
        }}
      />
      <Stack.Screen
        name="post/[id]"
        options={{ animation: "slide_from_right" }}
      />
      <Stack.Screen
        name="messages/[id]"
        options={{ animation: "slide_from_right" }}
      />
      <Stack.Screen
        name="voice-call/[id]"
        options={{ animation: "slide_from_bottom" }}
      />
      <Stack.Screen
        name="voice-space/[id]"
        options={{ animation: "slide_from_bottom" }}
      />
    </Stack>
  );
}

function AppShell() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider value={navigationTheme}>
          <AuthProvider>
            <PresenceProvider>
              <StatusBar style="light" />
              <AppNavigation />
            </PresenceProvider>
          </AuthProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

export default function RootLayout() {
  return <AppShell />;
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
  loadingBody: {
    ...theme.typeScale.subhead,
    color: theme.colors.textMuted,
    textAlign: "center",
  },
  setupActions: {
    flexDirection: "row",
    gap: theme.spacing.sm,
    marginTop: theme.spacing.md,
  },
  setupButton: {
    borderRadius: theme.radius.pill,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 10,
  },
  setupButtonLabel: {
    ...theme.typeScale.bodyStrong,
    color: theme.colors.text,
  },
  pressed: {
    opacity: 0.82,
  },
});
