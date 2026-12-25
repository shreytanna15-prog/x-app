// Skip-auth is a dev-only bypass; it can never turn on in a release build.
export const isAuthSkipped =
  __DEV__ &&
  (process.env.EXPO_PUBLIC_SKIP_AUTH === "true" ||
    process.env.EXPO_PUBLIC_SKIP_AUTH === "1");

// Store-screenshot mode: dev-only, skips login and serves local fixtures.
export const isScreenshotMode =
  __DEV__ && process.env.EXPO_PUBLIC_SCREENSHOT_MODE === "1";

export const skipAuthSession = {
  user: {
    id: "skip-auth",
  },
};
