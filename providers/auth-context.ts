import { createContext, useContext } from "react";

import type {
  AuthProfile,
  OnboardingInput,
  ProfileUpdateInput,
  SignUpPayload,
} from "@/types/messaging";

export type AuthSession = {
  user: {
    id: string;
    email?: string | null;
    /** Login methods linked to this account, e.g. ["email", "google"]. */
    providers?: string[];
  };
};

export type AuthContextValue = {
  session: AuthSession | null;
  profile: AuthProfile | null;
  initializing: boolean;
  setupIssue: string | null;
  /** Signed in, but the user has not finished the onboarding screen yet. */
  needsOnboarding: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (payload: SignUpPayload) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  completeOnboarding: (input: OnboardingInput) => Promise<void>;
  updateProfile: (input: ProfileUpdateInput) => Promise<void>;
  deleteAccount: () => Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuthContext() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuthContext must be used within AuthProvider");
  }

  return context;
}
