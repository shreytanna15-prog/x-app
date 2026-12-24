import { Stack, ThemeProvider, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "react-native-reanimated";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { theme, navigationTheme } from "@/constants/theme";
import { useAuth } from "@/hooks/use-auth";
import { isAuthSkipped } from "@/lib/auth-config";
import { clerkTokenCache } from "@/lib/clerk/token-cache";
import { clerkPublishableKey, isClerkConfigured } from "@/lib/clerk-config";
import { AuthProvider } from "@/providers/auth-provider";
import { PresenceProvider } from "@/providers/presence-provider";
import { ClerkProvider } from "@clerk/expo";

SplashScreen.preventAutoHideAsync();

export const unstable_settings = {
  initialRouteName: "(tabs)",
};

function AppNavigation() {
  const router = useRouter();
  const segments = useSegments();
  const { initializing, session, setupIssue } = useAuth();

  useEffect(() => {
    if (initializing) {
      return;
    }

    if (isAuthSkipped) {
      const onSignInScreen = (segments[0] as string | undefined) === "sign-in";
      if (onSignInScreen) {
        router.replace("/(tabs)" as never);
      }
      return;
    }

    const onSignInScreen = (segments[0] as string | undefined) === "sign-in";

    if (!session && !onSignInScreen) {
      router.replace("/sign-in" as never);
      return;
    }

    if (session && onSignInScreen) {
      router.replace("/(tabs)" as never);
    }
  }, [initializing, router, segments, session]);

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
      <Stack.Screen name="(tabs)" />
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
  if (isClerkConfigured && !isAuthSkipped) {
    return (
      <ClerkProvider
        publishableKey={clerkPublishableKey}
        tokenCache={clerkTokenCache}
      >
        <AppShell />
      </ClerkProvider>
    );
  }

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
});
