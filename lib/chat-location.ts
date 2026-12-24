export const LOCATION_MESSAGE_PREFIX = "::pulse-location::";

export type ChatLocationPayload = {
  latitude: number;
  longitude: number;
  label: string;
  address?: string;
};

export function encodeLocationMessage(payload: ChatLocationPayload): string {
  return `${LOCATION_MESSAGE_PREFIX}${JSON.stringify(payload)}`;
}

export function parseLocationMessage(
  body: string | null | undefined,
): ChatLocationPayload | null {
  if (!body) {
    return null;
  }

  if (body.startsWith(LOCATION_MESSAGE_PREFIX)) {
    try {
      const parsed = JSON.parse(
        body.slice(LOCATION_MESSAGE_PREFIX.length),
      ) as ChatLocationPayload;

      if (
        typeof parsed.latitude === "number" &&
        typeof parsed.longitude === "number"
      ) {
        return parsed;
      }
    } catch {
      return null;
    }
  }

  const legacyMatch = body.match(
    /Location:\s*(-?\d+\.?\d*),\s*(-?\d+\.?\d*)/i,
  );

  if (legacyMatch) {
    return {
      latitude: Number(legacyMatch[1]),
      longitude: Number(legacyMatch[2]),
      label: "Shared location",
    };
  }

  return null;
}

export function getLocationMapsUrl(payload: ChatLocationPayload) {
  return `https://maps.google.com/?q=${payload.latitude},${payload.longitude}`;
}

export function formatLocationPreview(body: string | null | undefined) {
  const location = parseLocationMessage(body);
  return location ? `Location · ${location.label}` : body;
}
