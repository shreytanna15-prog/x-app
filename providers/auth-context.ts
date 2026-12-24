import { createContext, useContext } from "react";

import type { AuthProfile, SignUpPayload } from "@/types/messaging";

export type AuthSession = {
  user: {
    id: string;
  };
};

export type AuthContextValue = {
  session: AuthSession | null;
  profile: AuthProfile | null;
  initializing: boolean;
  setupIssue: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (payload: SignUpPayload) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuthContext() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuthContext must be used within AuthProvider");
  }

  return context;
}
