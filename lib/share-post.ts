import * as Linking from "expo-linking";
import { Alert, Share } from "react-native";

import { sendTextMessage } from "@/lib/messaging";
import type { Post } from "@/types/posts";

export function getPostShareUrl(postId: string) {
  return Linking.createURL(`/post/${postId}`);
}

export function buildPostShareMessage(post: Post) {
  const authorName = post.author?.name ?? "Someone";
  const authorHandle = post.author?.handle ?? "";
  const excerpt = post.content?.trim();
  const preview = excerpt
    ? excerpt.length > 240
      ? `${excerpt.slice(0, 240)}…`
      : excerpt
    : post.image
      ? "[Image post]"
      : "";
  const link = getPostShareUrl(post.id);

  return [
    `Check out this post from ${authorName}${authorHandle ? ` (${authorHandle})` : ""}:`,
    preview,
    link,
  ]
    .filter(Boolean)
    .join("\n\n");
}

export async function sharePostExternally(post: Post) {
  const message = buildPostShareMessage(post);
  await Share.share({
    message,
    title: "Share post",
  });
}

export async function sharePostToThread(threadId: string, post: Post) {
  await sendTextMessage(threadId, buildPostShareMessage(post));
}

export function showShareError(error: unknown) {
  Alert.alert(
    "Share failed",
    error instanceof Error ? error.message : "Unable to share this post right now.",
  );
}
