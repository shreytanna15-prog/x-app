import { Redirect } from "expo-router";

// Google sign-in redirects back to erudite://auth/callback.
// The auth session is finished in the sign-in flow; this route only
// stops expo-router from showing "unmatched route" when the app reopens.
export default function AuthCallbackScreen() {
  return <Redirect href="/(tabs)" />;
}
