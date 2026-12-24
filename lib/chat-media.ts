import { Directory, File, Paths } from "expo-file-system";
import * as Linking from "expo-linking";
import { openBrowserAsync } from "expo-web-browser";

import { parseLocationMessage } from "@/lib/chat-location";
import type { ChatMessageRecord } from "@/types/messaging";

export type ChatMediaKind = "image" | "video" | "document" | null;

const VIDEO_CACHE_DIR = "chat-media";

export function getChatMediaKind(
  message: ChatMessageRecord,
): ChatMediaKind {
  if (!message.media_path || !message.media_url) {
    return null;
  }

  if (message.media_mime_type?.startsWith("video/")) {
    return "video";
  }

  if (isChatDocument(message)) {
    return "document";
  }

  if (
    !message.media_mime_type ||
    message.media_mime_type.startsWith("image/")
  ) {
    return "image";
  }

  return "document";
}

export function isChatDocument(message: ChatMessageRecord): boolean {
  if (!message.media_path) {
    return false;
  }

  if (message.media_mime_type?.startsWith("video/")) {
    return false;
  }

  if (message.body && !parseLocationMessage(message.body)) {
    return true;
  }

  if (
    message.media_mime_type &&
    !message.media_mime_type.startsWith("image/") &&
    !message.media_mime_type.startsWith("video/")
  ) {
    return true;
  }

  return false;
}

export function getDocumentFileName(message: ChatMessageRecord) {
  if (message.body && !parseLocationMessage(message.body)) {
    return message.body;
  }

  const pathSegment = message.media_path?.split("/").pop();
  return pathSegment ?? "Attachment";
}

export function getDocumentIconName(
  filename: string,
  mimeType?: string | null,
): "document-text" | "image" | "document" {
  const lower = filename.toLowerCase();

  if (
    mimeType?.startsWith("image/") ||
    /\.(jpe?g|png|gif|webp|heic|bmp)$/i.test(lower)
  ) {
    return "image";
  }

  if (/\.pdf$/i.test(lower) || mimeType === "application/pdf") {
    return "document-text";
  }

  return "document";
}

function sanitizeFileName(name: string) {
  return name.replace(/[^\w.\-() ]+/g, "_").trim() || "attachment";
}

function ensureVideoCacheDir() {
  const cacheDir = new Directory(Paths.cache, VIDEO_CACHE_DIR);

  if (!cacheDir.exists) {
    cacheDir.create();
  }

  return cacheDir;
}

function getVideoCacheFile(mediaPath: string) {
  const cacheDir = ensureVideoCacheDir();
  const safeName = sanitizeFileName(mediaPath.split("/").pop() ?? "video.mp4");
  return new File(cacheDir, safeName);
}

function isValidCachedVideo(file: File) {
  return file.exists && file.size > 10_000;
}

export function getCachedVideoUri(mediaPath?: string | null) {
  if (!mediaPath) {
    return null;
  }

  const file = getVideoCacheFile(mediaPath);
  return isValidCachedVideo(file) ? file.uri : null;
}

export async function saveVideoToCache(sourceUri: string, mediaPath: string) {
  const destination = getVideoCacheFile(mediaPath);

  if (destination.exists) {
    destination.delete();
  }

  const source = new File(sourceUri);
  const bytes = await source.arrayBuffer();
  destination.write(new Uint8Array(bytes));

  return destination.uri;
}

async function writeRemoteVideoToCache(remoteUrl: string, mediaPath: string) {
  const destination = getVideoCacheFile(mediaPath);

  if (destination.exists) {
    destination.delete();
  }

  try {
    await File.downloadFileAsync(remoteUrl, destination);

    if (isValidCachedVideo(destination)) {
      return destination.uri;
    }
  } catch {
    // Fall back to fetch below.
  }

  const response = await fetch(remoteUrl);

  if (!response.ok) {
    throw new Error("Unable to download this video.");
  }

  const buffer = await response.arrayBuffer();
  destination.write(new Uint8Array(buffer));

  if (!isValidCachedVideo(destination)) {
    throw new Error("Downloaded video file is invalid.");
  }

  return destination.uri;
}

export async function resolveVideoPlaybackUri(
  mediaPath: string,
  signedUrl: string,
) {
  const cached = getCachedVideoUri(mediaPath);

  if (cached) {
    return cached;
  }

  return writeRemoteVideoToCache(signedUrl, mediaPath);
}

export async function prefetchThreadVideos(messages: ChatMessageRecord[]) {
  const videos = messages.filter(
    (message) =>
      message.media_mime_type?.startsWith("video/") &&
      message.media_path &&
      message.media_url &&
      !getCachedVideoUri(message.media_path),
  );

  await Promise.all(
    videos.map(async (message) => {
      try {
        await writeRemoteVideoToCache(
          message.media_url!,
          message.media_path!,
        );
      } catch {
        // Ignore background prefetch failures.
      }
    }),
  );
}

export function getVideoCacheFileName(
  mediaPath?: string | null,
  mimeType?: string | null,
) {
  if (mediaPath) {
    const segment = mediaPath.split("/").pop();
    if (segment) {
      return segment;
    }
  }

  const extension = mimeType === "video/quicktime" ? "mov" : "mp4";
  return `chat-video-${Date.now()}.${extension}`;
}

export async function cacheRemoteMedia(
  url: string,
  filename: string,
  options?: { refresh?: boolean },
) {
  const cacheDir = new Directory(Paths.cache, VIDEO_CACHE_DIR);

  if (!cacheDir.exists) {
    cacheDir.create();
  }

  const safeName = sanitizeFileName(filename);
  const destination = new File(cacheDir, safeName);

  if (destination.exists) {
    if (!options?.refresh) {
      return destination.uri;
    }

    destination.delete();
  }

  const file = await File.downloadFileAsync(url, destination);
  return file.uri;
}

async function downloadToCache(url: string, filename: string) {
  const cacheDir = new Directory(Paths.cache, "chat-attachments");

  if (!cacheDir.exists) {
    cacheDir.create();
  }

  const safeName = sanitizeFileName(filename);
  const destination = new File(cacheDir, safeName);

  if (destination.exists) {
    destination.delete();
  }

  return File.downloadFileAsync(url, destination);
}

export async function openChatDocument(
  url: string,
  filename: string,
  mimeType?: string | null,
) {
  if (!url) {
    throw new Error("This file is no longer available.");
  }

  const lower = filename.toLowerCase();
  const isPdf =
    mimeType === "application/pdf" || lower.endsWith(".pdf");
  const isImage =
    mimeType?.startsWith("image/") ||
    /\.(jpe?g|png|gif|webp|heic|bmp)$/i.test(lower);

  if (isPdf || isImage) {
    await openBrowserAsync(url);
    return;
  }

  try {
    const file = await downloadToCache(url, filename);
    const canOpen = await Linking.canOpenURL(file.uri);

    if (canOpen) {
      await Linking.openURL(file.uri);
      return;
    }
  } catch {
    // Fall through to remote URL.
  }

  const canOpenRemote = await Linking.canOpenURL(url);

  if (canOpenRemote) {
    await Linking.openURL(url);
    return;
  }

  throw new Error("Unable to open this file on your device.");
}
