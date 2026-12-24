/**
 * No-op stub so @clerk/expo is never loaded when auth is disabled.
 * Prevents Expo Go / dev-client crashes from missing ClerkExpo native module.
 */
function ClerkProvider({ children }) {
  return children;
}

function useAuth() {
  return {
    isSignedIn: false,
    isLoaded: true,
    getToken: async () => null,
    userId: null,
    signOut: async () => undefined,
  };
}

function useUser() {
  return { user: null, isLoaded: true };
}

function useSignIn() {
  return {};
}

function useSignUp() {
  return {};
}

module.exports = {
  ClerkProvider,
  useAuth,
  useUser,
  useSignIn,
  useSignUp,
};
