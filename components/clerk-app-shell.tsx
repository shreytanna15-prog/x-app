import { ClerkProvider } from "@clerk/expo";
import { RootNavigator } from "@/components/root-navigator";
import { navigationTheme } from "@/constants/theme";
import { clerkTokenCache } from "@/lib/clerk/token-cache";
import { clerkPublishableKey } from "@/lib/clerk-config";
import { AuthProvider } from "@/providers/auth-provider";
import { PresenceProvider } from "@/providers/presence-provider";
import { ThemeProvider } from "@react-navigation/native";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

export function ClerkAppShell() {
  return (
    <ClerkProvider publishableKey={clerkPublishableKey} tokenCache={clerkTokenCache}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <ThemeProvider value={navigationTheme}>
            <AuthProvider>
              <PresenceProvider>
                <StatusBar style="light" />
                <RootNavigator />
              </PresenceProvider>
            </AuthProvider>
          </ThemeProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </ClerkProvider>
  );
}
