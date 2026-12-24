import { theme } from "@/constants/theme";
import { Stack, useRouter, useSegments } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";

export function RootNavigator() {
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    void SplashScreen.hideAsync();
  }, []);

  useEffect(() => {
    const inTabs = (segments[0] as string | undefined) === "(tabs)";
    if (!inTabs) {
      router.replace("/(tabs)" as never);
    }
  }, [router, segments]);

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.colors.background },
        animation: "fade_from_bottom",
      }}
    >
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
        options={{
          animation: "slide_from_right",
        }}
      />
      <Stack.Screen
        name="messages/[id]"
        options={{
          animation: "slide_from_right",
        }}
      />
      <Stack.Screen
        name="voice-call/[id]"
        options={{
          animation: "slide_from_bottom",
        }}
      />
      <Stack.Screen
        name="voice-space/[id]"
        options={{
          animation: "slide_from_bottom",
        }}
      />
    </Stack>
  );
}
