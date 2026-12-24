export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 20;

/** Lowercase, drop a leading "@", keep only a-z, 0-9 and underscore. */
export function normalizeUsername(value: string) {
  return value
    .trim()
    .replace(/^@+/, "")
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "");
}

/** Returns an error message, or null when the username is valid. */
export function getUsernameError(value: string) {
  const raw = value.trim().replace(/^@+/, "");

  if (!raw) {
    return "Choose a username.";
  }

  if (/[^a-zA-Z0-9_]/.test(raw)) {
    return "Usernames can only use letters, numbers and underscores.";
  }

  if (raw.length < USERNAME_MIN_LENGTH || raw.length > USERNAME_MAX_LENGTH) {
    return `Usernames must be ${USERNAME_MIN_LENGTH}-${USERNAME_MAX_LENGTH} characters.`;
  }

  return null;
}
