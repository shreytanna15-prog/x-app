type AuthSessionConfig = {
  getAccessToken: () => Promise<string | null>;
  getUserId: () => string | null;
};

let authSessionConfig: AuthSessionConfig | null = null;

export function configureAuthSession(config: AuthSessionConfig) {
  authSessionConfig = config;
}

export async function getAuthAccessToken() {
  if (!authSessionConfig) {
    return null;
  }

  return authSessionConfig.getAccessToken();
}

export function getAuthUserId() {
  return authSessionConfig?.getUserId() ?? null;
}

export async function requireUserId() {
  const userId = getAuthUserId();

  if (!userId) {
    throw new Error("You need to be signed in to continue.");
  }

  return userId;
}
