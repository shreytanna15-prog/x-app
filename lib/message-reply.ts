import { getChatMediaKind } from "@/lib/chat-media";
import { formatLocationPreview, parseLocationMessage } from "@/lib/chat-location";
import type { ChatMessageRecord } from "@/types/messaging";

export function getMessageReplyPreview(message: ChatMessageRecord) {
  if (message.deleted_at) {
    return "This message was deleted";
  }

  const location = parseLocationMessage(message.body);
  if (location) {
    return location.label;
  }

  const mediaKind = getChatMediaKind(message);

  if (mediaKind === "image") {
    return "Photo";
  }

  if (mediaKind === "video") {
    return "Video";
  }

  if (mediaKind === "document") {
    return message.body?.trim() || "Document";
  }

  if (message.body?.trim()) {
    return message.body.trim();
  }

  return "Message";
}

export function getReplySenderLabel(
  senderId: string,
  currentUserId: string | undefined,
  peerName: string,
) {
  if (currentUserId && senderId === currentUserId) {
    return "You";
  }

  return peerName;
}

export function resolveReplyTarget(
  message: ChatMessageRecord,
  messages: ChatMessageRecord[],
) {
  if (!message.reply_to_message_id) {
    return null;
  }

  return messages.find((item) => item.id === message.reply_to_message_id) ?? null;
}

export function formatReplyPreviewForInbox(body: string | null) {
  if (!body) {
    return null;
  }

  return formatLocationPreview(body) ?? body;
}

export function isChatMessageDeleted(message: ChatMessageRecord) {
  return !!message.deleted_at;
}
