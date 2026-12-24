import { Redirect } from "expo-router";

import { isAuthSkipped } from "@/lib/auth-config";
import SupabaseSignInScreen from "@/screens/sign-in-supabase";

export default function SignInScreen() {
  if (isAuthSkipped) {
    return <Redirect href="/(tabs)" />;
  }

  return <SupabaseSignInScreen />;
}
