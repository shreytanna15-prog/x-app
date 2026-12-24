export const isAuthSkipped =
  process.env.EXPO_PUBLIC_SKIP_AUTH === "true" ||
  process.env.EXPO_PUBLIC_SKIP_AUTH === "1";

export const skipAuthSession = {
  user: {
    id: "skip-auth",
  },
};
