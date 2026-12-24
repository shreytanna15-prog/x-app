export const clerkPublishableKey =
  process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? "";

export const isClerkConfigured = Boolean(clerkPublishableKey);

export function getClerkSetupMessage() {
  if (!isClerkConfigured) {
    return "Add EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY to your .env file to enable phone sign-in.";
  }

  return null;
}

export const clerkSmsAllowlistHelp =
  "Enable international SMS in Clerk Dashboard → SMS → Settings. By default only US/Canada are allowed; add India (+91) or enable all countries.";
