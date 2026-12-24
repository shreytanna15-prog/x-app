/**
 * Clears Clerk's SMS country blocklist so all supported countries can receive OTPs.
 *
 * Usage:
 *   Add CLERK_SECRET_KEY to .env, then run:
 *   npm run clerk:enable-sms-countries
 *
 * Get your secret key from Clerk Dashboard -> API Keys (never put it in the mobile app).
 */
import "dotenv/config";

const secretKey = process.env.CLERK_SECRET_KEY;
const apiBase = "https://api.clerk.com/v1";

if (!secretKey) {
  console.error(
    "Missing CLERK_SECRET_KEY. Add it to .env, then run: npm run clerk:enable-sms-countries",
  );
  process.exit(1);
}

async function clerkRequest(path, options = {}) {
  const response = await fetch(`${apiBase}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
      ...(options.headers ?? {}),
    },
  });

  const body = await response.text();
  let parsed = null;

  try {
    parsed = body ? JSON.parse(body) : null;
  } catch {
    parsed = body;
  }

  return { response, parsed };
}

async function main() {
  const current = await clerkRequest("/instance/communication", { method: "GET" });

  if (!current.response.ok) {
    console.error(
      "Failed to read Clerk SMS settings:",
      current.response.status,
      current.parsed,
    );
    process.exit(1);
  }

  const blockedBefore =
    current.parsed?.blocked_country_codes ??
    current.parsed?.communication?.blocked_country_codes ??
    [];

  console.log(
    `Current blocked SMS countries (${blockedBefore.length}):`,
    blockedBefore.length ? blockedBefore.join(", ") : "none",
  );

  const updated = await clerkRequest("/instance/communication", {
    method: "PATCH",
    body: JSON.stringify({
      blocked_country_codes: [],
    }),
  });

  if (!updated.response.ok) {
    console.error(
      "Failed to update Clerk SMS countries:",
      updated.response.status,
      updated.parsed,
    );
    process.exit(1);
  }

  const blockedAfter =
    updated.parsed?.blocked_country_codes ??
    updated.parsed?.communication?.blocked_country_codes ??
    [];

  console.log("Clerk SMS country blocklist cleared. All SMS-tier countries are now allowed.");
  console.log(
    `Blocked countries after update (${blockedAfter.length}):`,
    blockedAfter.length ? blockedAfter.join(", ") : "none",
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
