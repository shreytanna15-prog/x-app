/**
 * Turn Supabase/Auth/Postgrest errors (and plain objects) into a readable string.
 */
export function getErrorMessage(
  error: unknown,
  fallback = "Something went wrong. Please try again.",
) {
  if (!error) {
    return fallback;
  }

  if (typeof error === "string" && error.trim()) {
    return error;
  }

  if (error instanceof Error && error.message.trim()) {
    const cause =
      "cause" in error && error.cause instanceof Error
        ? error.cause.message
        : null;

    if (
      /fetch failed|network request failed|failed to fetch|enotfound|network/i.test(
        error.message,
      ) ||
      (cause && /enotfound|network/i.test(cause))
    ) {
      return "Cannot reach Supabase. Check EXPO_PUBLIC_SUPABASE_URL in .env and your network connection.";
    }

    return error.message;
  }

  if (typeof error === "object" && error !== null && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message.trim()) {
      if (/fetch failed|network request failed|failed to fetch|enotfound/i.test(message)) {
        return "Cannot reach Supabase. Check EXPO_PUBLIC_SUPABASE_URL in .env and your network connection.";
      }
      return message;
    }
  }

  return fallback;
}
