import type {
  ChatMessageRecord,
  InboxThread,
  MessageDeliveryStatus,
} from "@/types/messaging";

export function getMessageDeliveryStatus(
  message: ChatMessageRecord,
  peerLastReadAt: string | null | undefined,
): MessageDeliveryStatus {
  if (
    peerLastReadAt &&
    new Date(peerLastReadAt).getTime() >= new Date(message.created_at).getTime()
  ) {
    return "read";
  }

  if (message.delivered_at) {
    return "delivered";
  }

  return "sent";
}

export function getThreadLastMessageDeliveryStatus(
  thread: InboxThread,
  currentUserId: string | null | undefined,
): MessageDeliveryStatus | null {
  if (
    !thread.last_message_preview ||
    !thread.last_message_sender_id ||
    !currentUserId ||
    thread.last_message_sender_id !== currentUserId
  ) {
    return null;
  }

  if (
    thread.peer_last_read_at &&
    thread.last_message_at &&
    new Date(thread.peer_last_read_at).getTime() >=
      new Date(thread.last_message_at).getTime()
  ) {
    return "read";
  }

  if (thread.last_message_delivered_at) {
    return "delivered";
  }

  return "sent";
}
