import type { ChatMessageRecord } from "@/types/messaging";

const SIGNED_URL_TTL_MS = 50 * 60 * 1000;

type CachedSignedUrl = {
  url: string;
  expiresAt: number;
};

const signedUrlCache = new Map<string, CachedSignedUrl>();

export function getCachedSignedUrl(mediaPath: string) {
  const cached = signedUrlCache.get(mediaPath);

  if (!cached) {
    return null;
  }

  if (cached.expiresAt <= Date.now()) {
    signedUrlCache.delete(mediaPath);
    return null;
  }

  return cached.url;
}

export function rememberSignedUrl(mediaPath: string, url: string) {
  signedUrlCache.set(mediaPath, {
    url,
    expiresAt: Date.now() + SIGNED_URL_TTL_MS,
  });
}

export function preserveMessageMediaUrls(
  previous: ChatMessageRecord[],
  next: ChatMessageRecord[],
) {
  const previousById = new Map(previous.map((message) => [message.id, message]));

  return next.map((message) => {
    const oldMessage = previousById.get(message.id);

    if (
      oldMessage?.media_path &&
      oldMessage.media_path === message.media_path &&
      oldMessage.media_url
    ) {
      return {
        ...message,
        media_url: oldMessage.media_url,
      };
    }

    return message;
  });
}
